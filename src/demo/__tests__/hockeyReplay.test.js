import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/hockey.json';
import {
  HOCKEY_PREGAME_MS, buildHockeyScoreboard, buildHockeySummary, buildHockeyTimeline, hockeyMarkers,
  hockeyPlayedIndexAt,
} from '../hockeyReplay';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';
import { normalizeGameSummary } from '../../services/normalizeGameSummary';
import { getHockeyManpower } from '../../services/hockeyManpower';

const timeline = buildHockeyTimeline(fixture);
const options = { kickoffDate: '2026-01-01T00:00Z' };
const allPlays = fixture.summary.plays;
const sampleTimes = [-HOCKEY_PREGAME_MS, 0, 1, timeline.endMs * 0.1, timeline.endMs * 0.3, timeline.endMs * 0.5,
  timeline.endMs * 0.8, timeline.endMs * 0.95, timeline.endMs - 1, timeline.endMs];
const scoreboardAt = ms => buildHockeyScoreboard(fixture, timeline, ms, options);
const clockOf = ms => scoreboardAt(ms).events[0].status.clock;

describe('hockey replay: timeline', () => {
  it('is chronological and covers every recorded play', () => {
    expect(timeline.steps).toHaveLength(allPlays.length);
    const times = timeline.steps.map(step => step.t);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times[0]).toBe(0);
  });

  it('repairs missing, garbage and out-of-order timestamps', () => {
    const hostile = structuredClone(fixture);
    hostile.summary.plays[3].wallclock = 'not a date';
    hostile.summary.plays[4].wallclock = undefined;
    hostile.summary.plays[5].wallclock = '1999-01-01T00:00:00Z';
    const repaired = buildHockeyTimeline(hostile).steps.map(step => step.t);
    for (let i = 1; i < repaired.length; i += 1) expect(repaired[i]).toBeGreaterThanOrEqual(repaired[i - 1]);
    expect(repaired.every(Number.isFinite)).toBe(true);
  });

  it.each([null, {}, { summary: {} }, { summary: { plays: [] } }, { summary: { plays: 'x' } }])(
    'rejects an unusable fixture %#',
    bad => {
      expect(() => buildHockeyTimeline(bad)).toThrow(TypeError);
    },
  );
});

describe('hockey replay: never leaks the future', () => {
  it.each(sampleTimes)('summary at %d ms only contains plays that already happened', ms => {
    const summary = buildHockeySummary(fixture, timeline, ms, options);
    const index = hockeyPlayedIndexAt(timeline, ms);
    expect(summary.plays).toHaveLength(index + 1);
    expect(summary.plays.map(play => play.id)).toEqual(timeline.steps.slice(0, index + 1).map(step => step.play.id));
  });

  it('scores never decrease, match the last play, and the final matches the recording', () => {
    let previous = { away: 0, home: 0 };
    for (const ms of sampleTimes) {
      const competitors = scoreboardAt(ms).events[0].competitions[0].competitors;
      const away = Number(competitors.find(c => c.homeAway === 'away').score);
      const home = Number(competitors.find(c => c.homeAway === 'home').score);
      expect(away).toBeGreaterThanOrEqual(previous.away);
      expect(home).toBeGreaterThanOrEqual(previous.home);
      previous = { away, home };
    }
    const recorded = fixture.scoreboard.events[0].competitions[0].competitors;
    const final = scoreboardAt(timeline.endMs).events[0].competitions[0].competitors;
    for (const competitor of final) {
      const original = recorded.find(item => item.homeAway === competitor.homeAway);
      expect(competitor.score).toBe(original.score);
      expect(competitor.winner).toBe(original.winner);
    }
  });

  it('removes season leaders and running stats, which would show results from the future', () => {
    const competitors = scoreboardAt(timeline.endMs * 0.3).events[0].competitions[0].competitors;
    for (const competitor of competitors) {
      expect(competitor).not.toHaveProperty('leaders');
      expect(competitor).not.toHaveProperty('statistics');
    }
  });

  it('does not mutate the recorded fixture', () => {
    const before = JSON.stringify(fixture.summary.plays);
    buildHockeySummary(fixture, timeline, timeline.endMs * 0.5, options);
    scoreboardAt(timeline.endMs * 0.5);
    expect(JSON.stringify(fixture.summary.plays)).toBe(before);
  });
});

describe('hockey replay: game states', () => {
  it('is scheduled before puck drop', () => {
    const event = scoreboardAt(-HOCKEY_PREGAME_MS).events[0];
    expect(event.status.type.state).toBe('pre');
    expect(event.competitions[0].situation).toBeUndefined();
    expect(buildHockeySummary(fixture, timeline, -HOCKEY_PREGAME_MS, options).plays).toEqual([]);
  });

  it('shows an intermission between periods, with the game clock at zero', () => {
    const end = timeline.steps.find(step => step.play.type?.text === 'Period End' && step.t < timeline.endMs);
    const board = buildHockeyScoreboard(fixture, timeline, end.t, { ...options, speed: 10 });
    const event = board.events[0];
    expect(event.status.type.name).toBe('STATUS_END_PERIOD');
    expect(event.status.type.state).toBe('in');
    expect(event.status.displayClock).toBe('0:00');
    expect(event.status.intermissionSecondsRemaining).toBeGreaterThan(0);
    expect(normalizeScoreboard(board, 'nhl')[0].status.intermissionSecondsRemaining)
      .toBe(event.status.intermissionSecondsRemaining);
  });

  it('counts the game clock DOWN, although ESPN stamps plays with the time elapsed', () => {
    const play = timeline.steps.find(step => step.play.clock?.displayValue === '8:50' && step.play.period.number === 1);
    expect(scoreboardAt(play.t).events[0].status.displayClock).toBe('11:10');
    const early = timeline.steps.find(step => step.play.clock?.displayValue === '0:08' && step.play.period.number === 1);
    const late = timeline.steps.find(step => step.play.clock?.displayValue === '19:56' && step.play.period.number === 1);
    expect(clockOf(early.t)).toBeGreaterThan(clockOf(late.t));
  });

  it('starts each period with a full clock', () => {
    const start = timeline.steps.find(step => step.play.type?.text === 'Period Start');
    expect(scoreboardAt(start.t).events[0].status.displayClock).toBe('20:00');
    const overtime = timeline.steps.find(step => step.play.type?.text === 'Period Start' && step.play.period.number === 4);
    expect(scoreboardAt(overtime.t).events[0].status.displayClock).toBe('5:00');
  });

  it('ends in overtime exactly like the recording, and only then names a winner', () => {
    const final = scoreboardAt(timeline.endMs).events[0];
    expect(final.status.type.completed).toBe(true);
    expect(final.status.type.detail).toBe(fixture.scoreboard.events[0].status.type.detail);
    const midGame = scoreboardAt(timeline.endMs * 0.5).events[0];
    expect(midGame.competitions[0].competitors.some(c => c.winner)).toBe(false);
  });

  it('keeps per-period goals consistent with the running score', () => {
    for (const ms of [timeline.endMs * 0.5, timeline.endMs * 0.9, timeline.endMs]) {
      for (const competitor of scoreboardAt(ms).events[0].competitions[0].competitors) {
        expect(competitor.linescores.reduce((sum, line) => sum + line.value, 0)).toBe(Number(competitor.score));
      }
    }
  });
});

describe('hockey replay: works with the real app code', () => {
  it('produces a scoreboard the real normalizer accepts', () => {
    const [game] = normalizeScoreboard(scoreboardAt(timeline.endMs * 0.4), 'nhl');
    expect(game.homeTeam.abbreviation).toBe('BOS');
    expect(game.situation.lastPlay).toEqual(expect.any(String));
  });

  it('derives the power play from the latest play, as it does for a live game', () => {
    const withStrength = timeline.steps.find(step => step.play.strength?.text === 'Power Play' && step.play.team?.id);
    expect(withStrength).toBeDefined();
    const summary = buildHockeySummary(fixture, timeline, withStrength.t, options);
    const normalized = normalizeGameSummary(summary);
    expect(normalized.situation.powerPlay).toBe(true);
    expect(normalized.situation.powerPlayTeamId).toBe(String(withStrength.play.team.id));
  });

  it('estimates demo power-play time and manpower from the replayed penalties', () => {
    const withStrength = timeline.steps.find(step =>
      step.play.strength?.text === 'Power Play' && step.play.team?.id
    );
    const [game] = normalizeScoreboard(scoreboardAt(withStrength.t), 'nhl');
    const summary = buildHockeySummary(fixture, timeline, withStrength.t, options);

    expect(getHockeyManpower(summary.plays, game)).toMatchObject({
      powerPlay: true,
      powerPlayTeamId: '26',
      manpower: '5-on-4',
      timeRemaining: expect.any(String),
    });
  });
});

describe('hockey replay: playback markers', () => {
  const markers = hockeyMarkers(timeline);

  it('lists the periods in order, with intermissions, overtime and the final', () => {
    const labels = markers.periods.map(item => item.label);
    expect(labels[0]).toBe('Pregame');
    expect(labels.at(-1)).toBe('Final');
    expect(labels).toEqual(expect.arrayContaining(['1st period start', 'End of 1st', '3rd period start', 'Overtime period start']));
    const times = markers.periods.map(item => item.ms);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('uses season type to distinguish regular-season and playoff overtime', () => {
    const overtimeStart = timeline.steps.find(step =>
      step.play.type?.text === 'Period Start' && step.play.period?.number === 4
    );
    const regularStatus = scoreboardAt(overtimeStart.t).events[0].status;
    expect(regularStatus.type.detail).toContain(' - Overtime');
    expect(regularStatus.type.detail).not.toContain('1st Overtime');

    const playoffFixture = structuredClone(fixture);
    playoffFixture.scoreboard.events[0].season = { type: 3, slug: 'post-season' };
    const playoffStatus = buildHockeyScoreboard(playoffFixture, timeline, overtimeStart.t, options)
      .events[0].status;
    expect(playoffStatus.type.detail).toContain(' - 1st Overtime');
    expect(hockeyMarkers(timeline, playoffFixture.scoreboard.events[0].season).periods)
      .toContainEqual(expect.objectContaining({ label: '1st Overtime period start' }));
  });

  it('has one entry per goal and one per penalty', () => {
    expect(markers.goals).toHaveLength(allPlays.filter(play => play.scoringPlay).length);
    expect(markers.penalties).toHaveLength(allPlays.filter(play => play.type?.penaltyMinutes != null).length);
    expect(markers.penalties.length).toBeGreaterThan(0);
  });

  it('cuts oversized or hostile recorded text', () => {
    const hostile = structuredClone(fixture);
    const goal = hostile.summary.plays.find(play => play.scoringPlay);
    goal.text = `<img src=x onerror=alert(1)>${'x'.repeat(50_000)}`;
    const result = hockeyMarkers(buildHockeyTimeline(hostile));
    for (const item of [...result.goals, ...result.penalties]) expect(item.label.length).toBeLessThanOrEqual(90);
  });
});
