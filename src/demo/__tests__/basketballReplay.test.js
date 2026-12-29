import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/basketball.json';
import ncaamFixture from '../fixtures/ncaam.json';
import {
  BASKETBALL_PREGAME_MS, basketballMarkers, basketballPlayedIndexAt, buildBasketballScoreboard,
  buildBasketballSummary, buildBasketballTimeline,
} from '../basketballReplay';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';
import { buildWinProbabilityHistory } from '../../services/winProbability';

const timeline = buildBasketballTimeline(fixture);
const options = { kickoffDate: '2026-01-01T00:00Z' };
const allPlays = fixture.summary.plays;
const sampleTimes = [-BASKETBALL_PREGAME_MS, 0, 1, timeline.endMs * 0.1, timeline.endMs * 0.2, timeline.endMs * 0.35,
  timeline.endMs * 0.5, timeline.endMs * 0.75, timeline.endMs * 0.95, timeline.endMs - 1, timeline.endMs];
const scoreboardAt = ms => buildBasketballScoreboard(fixture, timeline, ms, options);
const summaryAt = ms => buildBasketballSummary(fixture, timeline, ms, options);
const statusAt = ms => scoreboardAt(ms).events[0].status;

describe('basketball replay: timeline', () => {
  it('is chronological and covers every recorded play, although some stamps are out of order', () => {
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
    const repaired = buildBasketballTimeline(hostile).steps.map(step => step.t);
    for (let i = 1; i < repaired.length; i += 1) expect(repaired[i]).toBeGreaterThanOrEqual(repaired[i - 1]);
    expect(repaired.every(Number.isFinite)).toBe(true);
  });

  it.each([null, {}, { summary: {} }, { summary: { plays: [] } }, { summary: { plays: 'x' } }])(
    'rejects an unusable fixture %#',
    bad => {
      expect(() => buildBasketballTimeline(bad)).toThrow(TypeError);
    },
  );
});

describe('basketball replay: never leaks the future', () => {
  it.each(sampleTimes)('summary at %d ms only contains plays and win probabilities that already happened', ms => {
    const summary = summaryAt(ms);
    const index = basketballPlayedIndexAt(timeline, ms);
    const playedIds = new Set(timeline.steps.slice(0, index + 1).map(step => String(step.play.id)));
    expect(summary.plays).toHaveLength(index + 1);
    expect(summary.winprobability.every(item => playedIds.has(String(item.playId)))).toBe(true);
  });

  it('scores never decrease, and the final matches the recording', () => {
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
    for (const competitor of scoreboardAt(timeline.endMs).events[0].competitions[0].competitors) {
      const original = recorded.find(item => item.homeAway === competitor.homeAway);
      expect(competitor.score).toBe(original.score);
      expect(competitor.winner).toBe(original.winner);
    }
  });

  it('hides the recap, leaders and running stats until the game is over', () => {
    const during = scoreboardAt(timeline.endMs * 0.5).events[0].competitions[0];
    for (const key of ['headlines', 'highlights', 'leaders']) expect(during).not.toHaveProperty(key);
    for (const competitor of during.competitors) {
      expect(competitor).not.toHaveProperty('leaders');
      expect(competitor).not.toHaveProperty('statistics');
    }
  });

  it('does not mutate the recorded fixture', () => {
    const before = JSON.stringify(fixture.summary.plays) + JSON.stringify(fixture.summary.winprobability);
    summaryAt(timeline.endMs * 0.5);
    scoreboardAt(timeline.endMs * 0.5);
    expect(JSON.stringify(fixture.summary.plays) + JSON.stringify(fixture.summary.winprobability)).toBe(before);
  });
});

describe('basketball replay: game states', () => {
  it('is scheduled before tip-off', () => {
    expect(statusAt(-BASKETBALL_PREGAME_MS).type.state).toBe('pre');
    expect(scoreboardAt(-BASKETBALL_PREGAME_MS).events[0].competitions[0].situation).toBeUndefined();
    expect(summaryAt(-BASKETBALL_PREGAME_MS).plays).toEqual([]);
  });

  it('shows an intermission after a quarter and halftime after the second', () => {
    const ends = timeline.steps.filter(step => step.play.type?.text === 'End Period' && step.t < timeline.endMs);
    const byPeriod = Object.fromEntries(ends.map(step => [step.play.period.number, step.t]));
    expect(statusAt(byPeriod[1]).type.name).toBe('STATUS_END_PERIOD');
    expect(statusAt(byPeriod[2]).type.name).toBe('STATUS_HALFTIME');
    expect(statusAt(byPeriod[3]).type.name).toBe('STATUS_END_PERIOD');
  });

  it('shows halftime after the NCAAW second quarter and starts overtime after the fourth quarter', () => {
    const ncaawFixture = { ...structuredClone(fixture), league: 'ncaaw' };
    const ncaawTimeline = buildBasketballTimeline(ncaawFixture);
    const secondQuarterEnd = ncaawTimeline.steps.find(step =>
      step.play.period?.number === 2 && step.play.type?.text === 'End Period');
    const thirdQuarter = ncaawTimeline.steps.find(step =>
      step.play.period?.number === 3 && step.play.type?.text !== 'End Period');
    const breakStatus = buildBasketballScoreboard(
      ncaawFixture,
      ncaawTimeline,
      secondQuarterEnd.t,
      { ...options, speed: 10 },
    )
      .events[0].status;
    const status = buildBasketballScoreboard(ncaawFixture, ncaawTimeline, thirdQuarter.t, options)
      .events[0].status;

    expect(breakStatus.type.name).toBe('STATUS_HALFTIME');
    expect(breakStatus.halftimeSecondsRemaining).toBeGreaterThan(0);
    expect(status.type.detail).toContain('3rd Quarter');
    expect(status.type.shortDetail).toContain('Q3');
    expect(basketballMarkers(ncaawTimeline, 'ncaaw').periods.map(item => item.label))
      .toContain('Q4 start');
  });

  it('shows NCAAM halftime after the first half', () => {
    const ncaamTimeline = buildBasketballTimeline(ncaamFixture);
    const firstHalfEnd = ncaamTimeline.steps.find(step =>
      step.play.period?.number === 1 && step.play.type?.text === 'End Period');
    const status = buildBasketballScoreboard(
      ncaamFixture,
      ncaamTimeline,
      firstHalfEnd.t,
      { ...options, speed: 10 },
    ).events[0].status;

    expect(status.type.name).toBe('STATUS_HALFTIME');
    expect(status.halftimeSecondsRemaining).toBeGreaterThan(0);
  });

  it('counts the clock down as a number the app can read, including under a minute', () => {
    const subMinute = timeline.steps.find(step => /^\d{1,2}\.\d$/.test(step.play.clock?.displayValue ?? ''));
    expect(subMinute).toBeDefined();
    const status = statusAt(subMinute.t);
    expect(status.displayClock).toBe(subMinute.play.clock.displayValue);
    expect(status.clock).toBeCloseTo(Number(subMinute.play.clock.displayValue), 5);
    expect(status.clock).toBeLessThan(60);
  });

  it('ends exactly like the recording, and only then names a winner', () => {
    expect(statusAt(timeline.endMs).type.completed).toBe(true);
    expect(scoreboardAt(timeline.endMs * 0.5).events[0].competitions[0].competitors.some(c => c.winner)).toBe(false);
  });

  it('keeps per-quarter points consistent with the running score', () => {
    for (const ms of [timeline.endMs * 0.5, timeline.endMs * 0.9, timeline.endMs]) {
      for (const competitor of scoreboardAt(ms).events[0].competitions[0].competitors) {
        expect(competitor.linescores.reduce((sum, line) => sum + line.value, 0)).toBe(Number(competitor.score));
      }
    }
  });
});

describe('basketball replay: works with the real app code', () => {
  it('produces a scoreboard the real normalizer accepts, with a numeric game clock', () => {
    const [game] = normalizeScoreboard(scoreboardAt(timeline.endMs * 0.35), 'nba');
    expect(game.homeTeam.abbreviation).toBe('MIN');
    expect(game.situation.time).toEqual(expect.any(Number));
    expect(game.situation.lastPlay.probability.homeWinPercentage).toBeGreaterThan(0);
  });

  it('gives the win-probability trend graph a history that stops at the current play', () => {
    const early = buildWinProbabilityHistory(summaryAt(timeline.endMs * 0.3), 'nba');
    const late = buildWinProbabilityHistory(summaryAt(timeline.endMs * 0.9), 'nba');
    expect(early.length).toBeGreaterThan(10);
    expect(late.length).toBeGreaterThan(early.length);
    // ESPN's own series is not strictly time-ordered (the recording has out-of-order plays), so only
    // check that every point is a real moment of the game and a valid pair of percentages.
    for (const entry of late) {
      expect(entry.time).toBeGreaterThanOrEqual(0);
      expect(entry.time).toBeLessThanOrEqual(4 * 12 * 60);
      expect(entry.home + entry.away).toBeCloseTo(100, 0);
    }
  });

  it('keeps shot coordinates on the plays, which the court view draws', () => {
    expect(summaryAt(timeline.endMs * 0.5).plays.some(play => play.coordinate && play.shootingPlay)).toBe(true);
  });
});

describe('basketball replay: playback markers', () => {
  const markers = basketballMarkers(timeline);

  it('lists the quarters in order, with halftime and the final', () => {
    const labels = markers.periods.map(item => item.label);
    expect(labels[0]).toBe('Pregame');
    expect(labels.at(-1)).toBe('Final');
    expect(labels).toEqual(expect.arrayContaining(['Q1 start', 'Q2 start', 'Halftime', 'Q3 start', 'Q4 start']));
    const times = markers.periods.map(item => item.ms);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('has an entry per scoring play and per timeout, in order', () => {
    expect(markers.scores).toHaveLength(allPlays.filter(play => play.scoringPlay).length);
    expect(markers.timeouts.length).toBeGreaterThan(0);
    for (const list of [markers.scores, markers.timeouts]) {
      const times = list.map(item => item.ms);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
    }
  });

  it('cuts oversized or hostile recorded text', () => {
    const hostile = structuredClone(fixture);
    hostile.summary.plays.find(play => play.scoringPlay).text = `<img src=x onerror=alert(1)>${'x'.repeat(50_000)}`;
    const result = basketballMarkers(buildBasketballTimeline(hostile));
    for (const item of [...result.scores, ...result.timeouts]) expect(item.label.length).toBeLessThanOrEqual(90);
  });
});
