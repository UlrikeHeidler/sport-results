import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/soccer.json';
import {
  SOCCER_PREGAME_MS, buildSoccerScoreboard, buildSoccerSummary, buildSoccerTimeline, soccerMarkers,
} from '../soccerReplay';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';

const timeline = buildSoccerTimeline(fixture);
const options = { kickoffDate: '2026-01-01T00:00Z' };
const sampleTimes = [-1000, 0, timeline.endMs * 0.01, timeline.endMs * 0.2, timeline.endMs * 0.38, timeline.endMs * 0.45,
  timeline.endMs * 0.6, timeline.endMs * 0.8, timeline.endMs * 0.95, timeline.endMs - 1, timeline.endMs];
const scoreboardAt = ms => buildSoccerScoreboard(fixture, timeline, ms, options);
const summaryAt = ms => buildSoccerSummary(fixture, timeline, ms, options);
const scores = ms => scoreboardAt(ms).events[0].competitions[0].competitors.map(c => Number(c.score));

describe('soccer replay: timeline', () => {
  it('keeps both feeds in order and covers every recorded entry', () => {
    expect(timeline.keySteps).toHaveLength(fixture.summary.keyEvents.length);
    expect(timeline.commentarySteps).toHaveLength(fixture.summary.commentary.length);
    for (const steps of [timeline.keySteps, timeline.commentarySteps]) {
      const times = steps.map(step => step.t);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(times.every(Number.isFinite)).toBe(true);
    }
  });

  it('repairs missing, garbage and out-of-order timestamps', () => {
    const hostile = structuredClone(fixture);
    hostile.summary.keyEvents[2].wallclock = 'garbage';
    hostile.summary.keyEvents[3].wallclock = undefined;
    hostile.summary.keyEvents[4].wallclock = '1999-01-01T00:00:00Z';
    hostile.summary.commentary[6].play.wallclock = null;
    const repaired = buildSoccerTimeline(hostile);
    for (const steps of [repaired.keySteps, repaired.commentarySteps]) {
      for (let i = 1; i < steps.length; i += 1) expect(steps[i].t).toBeGreaterThanOrEqual(steps[i - 1].t);
      expect(steps.every(step => Number.isFinite(step.t))).toBe(true);
    }
  });

  it.each([null, {}, { summary: {} }, { summary: { keyEvents: [], commentary: [] } },
    { summary: { keyEvents: [{ wallclock: 'nope' }], commentary: [] } },
    { summary: { keyEvents: [{ wallclock: '2026-01-01T00:00:00Z' }], commentary: 'x' } }])(
    'rejects an unusable fixture %#',
    bad => {
      expect(() => buildSoccerTimeline(bad)).toThrow(TypeError);
    },
  );
});

describe('soccer replay: never leaks the future', () => {
  it.each(sampleTimes)('summary at %d ms only contains entries that already happened', ms => {
    const summary = summaryAt(ms);
    expect(summary.keyEvents).toHaveLength(timeline.keySteps.filter(step => step.t <= ms).length);
    expect(summary.commentary).toHaveLength(timeline.commentarySteps.filter(step => step.t <= ms).length);
  });

  it('scores never decrease, and the final matches the recording', () => {
    let previous = [0, 0];
    for (const ms of sampleTimes) {
      const current = scores(ms);
      current.forEach((value, index) => expect(value).toBeGreaterThanOrEqual(previous[index]));
      previous = current;
    }
    const recorded = fixture.scoreboard.events[0].competitions[0].competitors.map(c => Number(c.score));
    expect(scores(timeline.endMs)).toEqual(recorded);
  });

  it('only shows cards and goals in `details` once the minute has been reached', () => {
    const early = scoreboardAt(timeline.endMs * 0.2).events[0].competitions[0];
    const reached = Number(early.status.clock);
    expect(early.details.length).toBeGreaterThan(0);
    for (const detail of early.details) expect(detail.clock.value).toBeLessThanOrEqual(reached);
    expect(scoreboardAt(timeline.endMs).events[0].competitions[0].details).toHaveLength(8);
  });

  it('removes season leaders and running stats', () => {
    for (const competitor of scoreboardAt(timeline.endMs * 0.5).events[0].competitions[0].competitors) {
      expect(competitor).not.toHaveProperty('leaders');
      expect(competitor).not.toHaveProperty('statistics');
    }
  });

  it('does not mutate the recorded fixture', () => {
    const before = JSON.stringify(fixture.summary.keyEvents) + JSON.stringify(fixture.summary.commentary);
    summaryAt(timeline.endMs * 0.5);
    scoreboardAt(timeline.endMs * 0.5);
    expect(JSON.stringify(fixture.summary.keyEvents) + JSON.stringify(fixture.summary.commentary)).toBe(before);
  });
});

describe('soccer replay: match states', () => {
  const statusAt = ms => scoreboardAt(ms).events[0].status;

  it('is scheduled before kickoff', () => {
    expect(statusAt(-1000).type.state).toBe('pre');
    expect(scores(-1000)).toEqual([0, 0]);
    expect(summaryAt(-1000).keyEvents).toEqual([]);
  });

  it('walks through first half, halftime, second half and full time', () => {
    const names = sampleTimes.map(ms => statusAt(ms).type.name);
    const order = ['STATUS_SCHEDULED', 'STATUS_FIRST_HALF', 'STATUS_HALFTIME', 'STATUS_SECOND_HALF', 'STATUS_FULL_TIME'];
    const seen = [...new Set(names)];
    expect(seen).toEqual(order.filter(name => seen.includes(name)));
    expect(seen).toEqual(expect.arrayContaining(order));
  });

  it('shows the match minute, which only moves forward within a half', () => {
    const first = timeline.keySteps.filter(step => step.event.period?.number === 1).map(step => step.t);
    let last = 0;
    for (const ms of [first[2], first[6], first[10]]) {
      const status = statusAt(ms);
      expect(status.displayClock).toMatch(/^\d+'/);
      expect(status.clock).toBeGreaterThanOrEqual(last);
      last = status.clock;
    }
  });

  it('keeps halftime at the break and the second half at 45 minutes or later', () => {
    const halftime = timeline.keySteps.find(step => step.event.type.text === 'Halftime');
    const halftimeStatus = buildSoccerScoreboard(
      fixture,
      timeline,
      halftime.t,
      { ...options, speed: 10 },
    ).events[0].status;
    expect(halftimeStatus.type.name).toBe('STATUS_HALFTIME');
    expect(halftimeStatus.halftimeSecondsRemaining).toBeGreaterThan(0);
    const second = timeline.keySteps.find(step => step.event.type.text.startsWith('Start 2nd Half'));
    expect(statusAt(second.t).clock).toBeGreaterThanOrEqual(2700);
  });

  it('ends exactly like the recording, and only then names a winner', () => {
    const final = scoreboardAt(timeline.endMs).events[0];
    expect(final.status.type.completed).toBe(true);
    expect(final.competitions[0].competitors.find(c => c.homeAway === 'home').winner).toBe(true);
    expect(scoreboardAt(timeline.endMs * 0.8).events[0].competitions[0].competitors.some(c => c.winner)).toBe(false);
  });

  it('works with the real scoreboard normalizer', () => {
    const [game] = normalizeScoreboard(scoreboardAt(timeline.endMs * 0.8), 'mls');
    expect(game.homeTeam.name).toBe('Charlotte FC');
    expect(game.homeTeam.score).toBe('1');
  });
});

describe('soccer replay: playback markers', () => {
  const markers = soccerMarkers(timeline);

  it('lists the match phases in order, from pregame to full time', () => {
    expect(markers.phases.map(item => item.label)).toEqual(['Pregame', 'Kickoff', 'Halftime', 'Second half', 'Full time']);
    const times = markers.phases.map(item => item.ms);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('has the goals, cards and substitutions of the match', () => {
    expect(markers.goals).toHaveLength(4);
    expect(markers.cards).toHaveLength(4);
    expect(markers.substitutions).toHaveLength(10);
  });

  it('cuts oversized or hostile recorded text', () => {
    const hostile = structuredClone(fixture);
    const goal = hostile.summary.keyEvents.find(event => event.scoringPlay);
    goal.shortText = `<img src=x onerror=alert(1)>${'x'.repeat(50_000)}`;
    hostile.summary.keyEvents.find(event => /card/i.test(event.type.text)).team = { displayName: 'y'.repeat(50_000) };
    const result = soccerMarkers(buildSoccerTimeline(hostile));
    for (const item of [...result.goals, ...result.cards]) expect(item.label.length).toBeLessThanOrEqual(90);
  });

  it('copes with events that have no team, clock or text', () => {
    const sparse = structuredClone(fixture);
    sparse.summary.keyEvents.forEach(event => { delete event.team; delete event.clock; delete event.text; delete event.shortText; });
    expect(() => soccerMarkers(buildSoccerTimeline(sparse))).not.toThrow();
  });
});
