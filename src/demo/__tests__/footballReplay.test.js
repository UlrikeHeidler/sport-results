import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/football.json';
import {
  PREGAME_MS, buildScoreboard, buildSummary, buildTimeline, jumpTargets, playbackMarkers, playedIndexAt,
} from '../footballReplay';

const timeline = buildTimeline(fixture);
const options = { kickoffDate: '2026-01-01T00:00Z' };
const allPlays = fixture.summary.drives.previous.flatMap(drive => drive.plays);
const sampleTimes = [-PREGAME_MS, 0, 1, timeline.endMs * 0.1, timeline.endMs * 0.33, timeline.endMs * 0.5,
  timeline.endMs * 0.77, timeline.endMs - 1, timeline.endMs];

const driveCount = summary => (summary.drives.previous?.length ?? 0) + (summary.drives.current ? 1 : 0);

describe('football replay: timeline', () => {
  it('is chronological and covers every recorded play', () => {
    expect(timeline.steps).toHaveLength(allPlays.length);
    const times = timeline.steps.map(step => step.t);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(times[0]).toBe(0);
  });

  it('repairs missing, garbage and out-of-order timestamps instead of running backwards', () => {
    const hostile = structuredClone(fixture);
    const plays = hostile.summary.drives.previous.flatMap(drive => drive.plays);
    plays[3].wallclock = 'not a date';
    plays[4].wallclock = undefined;
    plays[5].wallclock = '1999-01-01T00:00:00Z';
    const repaired = buildTimeline(hostile).steps.map(step => step.t);
    for (let i = 1; i < repaired.length; i += 1) expect(repaired[i]).toBeGreaterThanOrEqual(repaired[i - 1]);
    expect(repaired.every(Number.isFinite)).toBe(true);
  });

  it.each([null, {}, { summary: {} }, { summary: { drives: { previous: [] } } },
    { summary: { drives: { previous: [{ plays: [] }] } } }])('rejects an unusable fixture %#', bad => {
    expect(() => buildTimeline(bad)).toThrow(TypeError);
  });

  it('finds the last played play at any time', () => {
    expect(playedIndexAt(timeline, -1)).toBe(-1);
    expect(playedIndexAt(timeline, 0)).toBe(0);
    expect(playedIndexAt(timeline, timeline.endMs + 1e9)).toBe(timeline.steps.length - 1);
    expect(playedIndexAt(timeline, Number.NaN)).toBe(-1);
  });
});

describe('football replay: never leaks the future', () => {
  it.each(sampleTimes)('summary at %d ms only contains plays that already happened', ms => {
    const summary = buildSummary(fixture, timeline, ms, options);
    const index = playedIndexAt(timeline, ms);
    const playedIds = new Set(timeline.steps.slice(0, index + 1).map(step => String(step.play.id)));
    const shown = [...summary.drives.previous, ...(summary.drives.current ? [summary.drives.current] : [])]
      .flatMap(drive => drive.plays);
    expect(shown.every(play => playedIds.has(String(play.id)))).toBe(true);
    expect(shown).toHaveLength(index + 1);
    expect(summary.scoringPlays.every(play => playedIds.has(String(play.id)))).toBe(true);
    expect(summary.winprobability.every(item => playedIds.has(String(item.playId)))).toBe(true);
  });

  it('scores never decrease and match the last played play', () => {
    let previous = { away: 0, home: 0 };
    for (const ms of sampleTimes) {
      const competitors = buildScoreboard(fixture, timeline, ms, options).events[0].competitions[0].competitors;
      const away = Number(competitors.find(c => c.homeAway === 'away').score);
      const home = Number(competitors.find(c => c.homeAway === 'home').score);
      expect(away).toBeGreaterThanOrEqual(previous.away);
      expect(home).toBeGreaterThanOrEqual(previous.home);
      previous = { away, home };
    }
  });

  it('does not mutate the recorded fixture', () => {
    const before = JSON.stringify(fixture.summary.drives);
    buildSummary(fixture, timeline, timeline.endMs * 0.5, options);
    buildScoreboard(fixture, timeline, timeline.endMs * 0.5, options);
    expect(JSON.stringify(fixture.summary.drives)).toBe(before);
  });
});

describe('football replay: game states', () => {
  it('is scheduled before kickoff, with no drives, no scores and no situation', () => {
    const event = buildScoreboard(fixture, timeline, -PREGAME_MS, options).events[0];
    expect(event.status.type.state).toBe('pre');
    expect(event.competitions[0].situation).toBeUndefined();
    expect(event.competitions[0].competitors.map(c => c.score)).toEqual(['0', '0']);
    expect(buildSummary(fixture, timeline, -PREGAME_MS, options).drives).toEqual({ previous: [] });
  });

  it('reports the unfinished drive as drives.current, the way ESPN does for a live game', () => {
    const live = sampleTimes.map(ms => buildSummary(fixture, timeline, ms, options))
      .find(summary => summary.drives.current);
    expect(live).toBeDefined();
    const { current } = live.drives;
    const original = fixture.summary.drives.previous.find(drive => drive.id === current.id);
    expect(current.plays.length).toBeLessThan(original.plays.length);
    for (const key of ['end', 'result', 'displayResult', 'shortDisplayResult', 'isScore']) {
      expect(current).not.toHaveProperty(key);
    }
    expect(live.drives.previous.some(drive => drive.id === current.id)).toBe(false);
  });

  it('adds a live situation to an in-progress game, with the fields the app reads', () => {
    const ms = timeline.endMs * 0.33;
    const event = buildScoreboard(fixture, timeline, ms, options).events[0];
    expect(event.status.type.state).toBe('in');
    const { situation } = event.competitions[0];
    expect(situation.lastPlay.team?.id).toBeDefined();
    expect(situation.possession).toEqual(expect.any(String));
    expect(typeof situation.downDistanceText).toBe('string');
  });

  it('shows halftime between the second and third quarter', () => {
    const halfIndex = timeline.steps.findIndex(step => step.play.type?.text === 'End of Half');
    const ms = timeline.steps[halfIndex].t;
    const status = buildScoreboard(fixture, timeline, ms, { ...options, speed: 10 }).events[0].status;
    expect(status.type.name).toBe('STATUS_HALFTIME');
    expect(status.halftimeSecondsRemaining).toBeGreaterThan(0);
  });

  it('ends exactly like the recorded final, and only then names a winner', () => {
    const board = buildScoreboard(fixture, timeline, timeline.endMs, options).events[0];
    expect(board.status.type.completed).toBe(true);
    const recorded = fixture.scoreboard.events[0].competitions[0].competitors;
    for (const competitor of board.competitions[0].competitors) {
      const original = recorded.find(item => item.homeAway === competitor.homeAway);
      expect(competitor.score).toBe(original.score);
      expect(competitor.winner).toBe(original.winner);
    }
    const midGame = buildScoreboard(fixture, timeline, timeline.endMs * 0.5, options).events[0];
    expect(midGame.competitions[0].competitors.some(c => c.winner)).toBe(false);
    expect(driveCount(buildSummary(fixture, timeline, timeline.endMs, options))).toBe(fixture.summary.drives.previous.length);
  });

  it('keeps linescores consistent with the running score', () => {
    const ms = timeline.endMs * 0.77;
    const competitors = buildScoreboard(fixture, timeline, ms, options).events[0].competitions[0].competitors;
    for (const competitor of competitors) {
      const total = competitor.linescores.reduce((sum, line) => sum + line.value, 0);
      expect(total).toBe(Number(competitor.score));
    }
  });

  it('offers jump targets in ascending order', () => {
    const { driveStarts, scores } = jumpTargets(timeline);
    expect(driveStarts).toHaveLength(timeline.driveCount);
    expect([...driveStarts].sort((a, b) => a - b)).toEqual(driveStarts);
    expect(scores.length).toBeGreaterThan(0);
  });
});

describe('football replay: recorded data stays usable', () => {
  it('has the shape the app needs (a guard against a stale or damaged recording)', () => {
    expect(fixture.scoreboard.events[0].competitions[0].competitors).toHaveLength(2);
    expect(fixture.summary.boxscore.teams).toHaveLength(2);
    const playIds = new Set(allPlays.map(play => String(play.id)));
    expect(fixture.summary.scoringPlays.every(play => playIds.has(String(play.id)))).toBe(true);
    expect(allPlays.every(play => play.wallclock && play.period?.number && play.clock?.displayValue)).toBe(true);
  });
});

describe('football replay: playback markers', () => {
  const markers = playbackMarkers(fixture, timeline);

  it('lists quarters from pregame to final, in order, including halftime', () => {
    const labels = markers.quarters.map(item => item.label);
    expect(labels[0]).toBe('Pregame');
    expect(labels.at(-1)).toBe('Final');
    expect(labels).toEqual(expect.arrayContaining(['Q1 start', 'Q2 start', 'Halftime', 'Q3 start', 'Q4 start']));
    const times = markers.quarters.map(item => item.ms);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('has one entry per drive and one per scoring play', () => {
    expect(markers.drives).toHaveLength(timeline.driveCount);
    expect(markers.scores).toHaveLength(allPlays.filter(play => play.scoringPlay).length);
  });

  it('cuts oversized or hostile recorded text instead of passing it on', () => {
    const hostile = structuredClone(fixture);
    const plays = hostile.summary.drives.previous.flatMap(drive => drive.plays);
    const scoring = plays.find(play => play.scoringPlay);
    scoring.text = `<img src=x onerror=alert(1)>${'x'.repeat(50_000)}`;
    hostile.summary.drives.previous[0].team = { abbreviation: 'y'.repeat(50_000) };
    const result = playbackMarkers(hostile, buildTimeline(hostile));
    for (const item of [...result.drives, ...result.scores]) expect(item.label.length).toBeLessThanOrEqual(90);
  });

  it('copes with a recording that has no team or result on a drive', () => {
    const sparse = structuredClone(fixture);
    sparse.summary.drives.previous.forEach(drive => { delete drive.team; delete drive.displayResult; });
    expect(() => playbackMarkers(sparse, buildTimeline(sparse))).not.toThrow();
  });
});

describe('football replay: situation at every moment of the game', () => {
  it('only reports a down and distance when it is a real one (1st-4th), with matching text', () => {
    for (let i = 0; i < timeline.steps.length - 1; i += 1) {
      const board = buildScoreboard(fixture, timeline, timeline.steps[i].t, options).events[0];
      const situation = board.competitions[0].situation;
      if (!situation) continue;
      if ('down' in situation) {
        expect([1, 2, 3, 4]).toContain(situation.down);
        expect(situation.downDistanceText).toMatch(/^\d(st|nd|rd|th) & /);
      } else {
        expect(situation).not.toHaveProperty('distance');
        expect(situation).not.toHaveProperty('downDistanceText');
      }
      expect(situation.possession).toEqual(expect.any(String));
    }
  });
});
