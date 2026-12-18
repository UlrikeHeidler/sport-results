import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/baseball.json';
import {
  BASEBALL_PREGAME_MS, baseballMarkers, baseballPlayedIndexAt, buildBaseballScoreboard, buildBaseballSummary,
  buildBaseballTimeline, halfLabel,
} from '../baseballReplay';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';

const timeline = buildBaseballTimeline(fixture);
const options = { kickoffDate: '2026-01-01T00:00Z' };
const allPlays = fixture.summary.plays;
const sampleTimes = [-BASEBALL_PREGAME_MS, 0, 1, timeline.endMs * 0.1, timeline.endMs * 0.25, timeline.endMs * 0.4,
  timeline.endMs * 0.6, timeline.endMs * 0.8, timeline.endMs * 0.95, timeline.endMs - 1, timeline.endMs];
const scoreboardAt = ms => buildBaseballScoreboard(fixture, timeline, ms, options);
const summaryAt = ms => buildBaseballSummary(fixture, timeline, ms, options);
const competitionAt = ms => scoreboardAt(ms).events[0].competitions[0];
const situationAt = ms => competitionAt(ms).situation;

describe('baseball replay: timeline', () => {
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
    const repaired = buildBaseballTimeline(hostile).steps.map(step => step.t);
    for (let i = 1; i < repaired.length; i += 1) expect(repaired[i]).toBeGreaterThanOrEqual(repaired[i - 1]);
    expect(repaired.every(Number.isFinite)).toBe(true);
  });

  it.each([null, {}, { summary: {} }, { summary: { plays: [] } }, { summary: { plays: 'x' } }])(
    'rejects an unusable fixture %#',
    bad => {
      expect(() => buildBaseballTimeline(bad)).toThrow(TypeError);
    },
  );

  it('keeps no field that points into the play list by index, which would break once plays are cut', () => {
    expect(fixture.summary).not.toHaveProperty('atBats');
    expect(fixture.summary).not.toHaveProperty('playsMap');
  });
});

describe('baseball replay: never leaks the future', () => {
  it.each(sampleTimes)('summary at %d ms only contains plays that already happened', ms => {
    expect(summaryAt(ms).plays).toHaveLength(baseballPlayedIndexAt(timeline, ms) + 1);
  });

  it('scores, hits and errors never decrease, and the final matches the recording', () => {
    let previous = { away: [0, 0, 0], home: [0, 0, 0] };
    for (const ms of sampleTimes) {
      const competitors = competitionAt(ms).competitors;
      const read = side => {
        const item = competitors.find(c => c.homeAway === side);
        return [Number(item.score), item.hits, item.errors];
      };
      for (const side of ['away', 'home']) {
        read(side).forEach((value, index) => expect(value).toBeGreaterThanOrEqual(previous[side][index]));
      }
      previous = { away: read('away'), home: read('home') };
    }
    const recorded = fixture.scoreboard.events[0].competitions[0].competitors;
    for (const competitor of competitionAt(timeline.endMs).competitors) {
      const original = recorded.find(item => item.homeAway === competitor.homeAway);
      expect(competitor.score).toBe(original.score);
      expect(competitor.hits).toBe(original.hits);
      expect(competitor.errors).toBe(original.errors);
      expect(competitor.winner).toBe(original.winner);
    }
  });

  it('does not give the result away through the series line while the game is on', () => {
    const during = competitionAt(timeline.endMs * 0.5).series;
    expect(during.completed).toBe(false);
    expect(during.summary).not.toMatch(/wins series/i);
    expect(during.summary).toMatch(/leads series|tied/);
    // One win fewer than after the game, for the team that won it.
    const finalSeries = competitionAt(timeline.endMs).series;
    expect(finalSeries.summary).toBe(fixture.scoreboard.events[0].competitions[0].series.summary);
    const winnerId = fixture.scoreboard.events[0].competitions[0].competitors.find(c => c.winner).id;
    const winsOf = (series, id) => series.competitors.find(c => String(c.id) === String(id)).wins;
    expect(winsOf(during, winnerId)).toBe(winsOf(finalSeries, winnerId) - 1);
  });

  it('hides the recap, leaders, running stats and the winning pitcher until the game is over', () => {
    const during = competitionAt(timeline.endMs * 0.5);
    for (const key of ['headlines', 'highlights', 'leaders']) expect(during).not.toHaveProperty(key);
    for (const competitor of during.competitors) expect(competitor).not.toHaveProperty('statistics');
    expect(summaryAt(timeline.endMs * 0.5).header.competitions[0].status).not.toHaveProperty('featuredAthletes');
    expect(summaryAt(timeline.endMs).header.competitions[0].status.featuredAthletes).toBeDefined();
  });

  it('does not name the winning and losing pitchers in the boxscore until the game is decided', () => {
    const decisions = summary => summary.boxscore.players.flatMap(team => team.statistics)
      .flatMap(group => group.athletes ?? []).flatMap(entry => entry.notes ?? [])
      .filter(note => note.type === 'pitchingDecision');
    expect(decisions(fixture.summary).length).toBeGreaterThan(0);
    expect(decisions(summaryAt(timeline.endMs * 0.5))).toEqual([]);
    expect(decisions(summaryAt(timeline.endMs - 1))).toEqual([]);
    expect(decisions(summaryAt(timeline.endMs))).toHaveLength(decisions(fixture.summary).length);
  });

  it('does not mutate the recorded fixture', () => {
    const before = JSON.stringify(fixture.summary.plays) + JSON.stringify(fixture.scoreboard.events[0].competitions[0].series);
    summaryAt(timeline.endMs * 0.5);
    scoreboardAt(timeline.endMs * 0.5);
    expect(JSON.stringify(fixture.summary.plays) + JSON.stringify(fixture.scoreboard.events[0].competitions[0].series)).toBe(before);
  });
});

describe('baseball replay: the live at-bat', () => {
  const liveTimes = sampleTimes.filter(ms => ms > 0 && ms < timeline.endMs);

  it('is scheduled before the first pitch, and final at the end', () => {
    expect(scoreboardAt(-BASEBALL_PREGAME_MS).events[0].status.type.state).toBe('pre');
    expect(situationAt(-BASEBALL_PREGAME_MS)).toBeUndefined();
    expect(scoreboardAt(timeline.endMs).events[0].status.type.completed).toBe(true);
    expect(situationAt(timeline.endMs)).toBeUndefined();
  });

  it('always reports a count, outs and bases the tile can draw', () => {
    for (const ms of liveTimes) {
      const situation = situationAt(ms);
      expect(situation.balls).toBeGreaterThanOrEqual(0);
      expect(situation.balls).toBeLessThanOrEqual(3);
      expect(situation.strikes).toBeGreaterThanOrEqual(0);
      expect(situation.strikes).toBeLessThanOrEqual(2);
      expect(situation.outs).toBeGreaterThanOrEqual(0);
      expect(situation.outs).toBeLessThanOrEqual(3);
      for (const base of ['onFirst', 'onSecond', 'onThird']) expect(typeof situation[base]).toBe('boolean');
    }
  });

  it('clears the count, outs and bases between half-innings', () => {
    const midInning = timeline.steps.find(step => ['Mid', 'End'].includes(step.play.period?.type));
    const situation = situationAt(midInning.t);
    expect(situation).toMatchObject({ balls: 0, strikes: 0, outs: 0, onFirst: false, onSecond: false, onThird: false });
    expect(situation.batter).toBeUndefined();
  });

  it('names the batter and the pitcher from the boxscore, and counts the pitcher\'s pitches up', () => {
    const early = situationAt(timeline.endMs * 0.1);
    expect(early.batter.athlete.displayName).not.toMatch(/^Player \d+$/);
    expect(early.pitcher.athlete.displayName).not.toMatch(/^Player \d+$/);
    // The first plays of a half-inning name no pitcher yet (also in ESPN's own data); compare pitches.
    const pitches = ms => Number(situationAt(ms).pitcher.summary.split(' ')[0]);
    const thrown = timeline.steps.filter(step => step.play.period.number === 2 && step.play.period.type === 'Top'
      && step.play.pitchType && step.play.participants?.some(item => item.type === 'pitcher'));
    expect(thrown.length).toBeGreaterThan(4);
    // The last pitch of an inning shares its timestamp with the end-of-inning plays (a break, no
    // pitcher), so only compare moments with a pitcher on the mound.
    const counts = thrown.map(step => situationAt(step.t)).filter(situation => situation.pitcher)
      .map(situation => Number(situation.pitcher.summary.split(' ')[0]));
    expect(counts.length).toBeGreaterThan(3);
    expect(counts.at(-1)).toBeGreaterThan(counts[0]);
    expect(pitches(thrown[1].t)).toBeGreaterThan(0);
  });

  it('puts runners on base when the recording has them', () => {
    expect(liveTimes.some(ms => situationAt(ms).onFirst || situationAt(ms).onSecond || situationAt(ms).onThird)).toBe(true);
    const withRunners = timeline.steps.find(step => step.play.onFirst && !['Mid', 'End'].includes(step.play.period.type));
    expect(situationAt(withRunners.t).onFirst).toBe(true);
    // ...and leaves them off when the recording has none: the very first at-bat of the game.
    const firstPitch = timeline.steps.find(step => step.play.pitchType);
    expect(firstPitch.play.onFirst).toBeUndefined();
    expect(situationAt(firstPitch.t)).toMatchObject({ onFirst: false, onSecond: false, onThird: false });
  });

  it('labels the half-inning the way ESPN words it, so the app can tell top from bottom', () => {
    const top = timeline.steps.find(step => step.play.period.type === 'Top' && step.play.period.number === 3);
    const bottom = timeline.steps.find(step => step.play.period.type === 'Bottom' && step.play.period.number === 3);
    expect(scoreboardAt(top.t).events[0].status.type.detail).toMatch(/top 3rd/i);
    expect(scoreboardAt(bottom.t).events[0].status.type.detail).toMatch(/bottom 3rd/i);
    expect(halfLabel(bottom.play)).toBe('Bot 3rd');
  });

  it('keeps per-inning runs consistent with the running score', () => {
    for (const ms of [timeline.endMs * 0.6, timeline.endMs]) {
      for (const competitor of competitionAt(ms).competitors) {
        expect(competitor.linescores.reduce((sum, line) => sum + line.value, 0)).toBe(Number(competitor.score));
      }
    }
  });
});

describe('baseball replay: works with the real app code', () => {
  it('produces a scoreboard the real normalizer accepts, with a live baseball situation', () => {
    const [game] = normalizeScoreboard(scoreboardAt(timeline.endMs * 0.25), 'mlb');
    expect(game.situation).toMatchObject({
      balls: expect.any(Number), strikes: expect.any(Number), outs: expect.any(Number),
      halfInning: expect.stringMatching(/^(top|middle|bottom|end)$/),
    });
    expect(game.situation.currentBatter.displayName).toEqual(expect.any(String));
    expect(game.homeTeam.hits).toEqual(expect.any(Number));
  });
});

describe('baseball replay: playback markers', () => {
  const markers = baseballMarkers(timeline);

  it('lists every half-inning in order, from pregame to final', () => {
    const labels = markers.periods.map(item => item.label);
    expect(labels[0]).toBe('Pregame');
    expect(labels.at(-1)).toBe('Final');
    expect(labels).toEqual(expect.arrayContaining(['Top 1st', 'Bot 1st', 'Top 9th']));
    const times = markers.periods.map(item => item.ms);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('has one entry per run, hit and strikeout, each once', () => {
    expect(markers.runs).toHaveLength(allPlays.filter(play => play.scoringPlay && play.type?.text === 'Play Result').length);
    expect(markers.hits.length).toBeGreaterThan(0);
    expect(markers.strikeouts.length).toBeGreaterThan(0);
    for (const list of [markers.runs, markers.hits, markers.strikeouts]) {
      const times = list.map(item => item.ms);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
    }
  });

  it('cuts oversized or hostile recorded text', () => {
    const hostile = structuredClone(fixture);
    hostile.summary.plays.find(play => play.scoringPlay && play.type.text === 'Play Result').text =
      `<img src=x onerror=alert(1)>${'x'.repeat(50_000)}`;
    const result = baseballMarkers(buildBaseballTimeline(hostile));
    for (const item of [...result.runs, ...result.hits, ...result.strikeouts]) expect(item.label.length).toBeLessThanOrEqual(90);
  });

  it('copes with plays that have no period, participants or text', () => {
    const sparse = structuredClone(fixture);
    sparse.summary.plays.forEach(play => { delete play.period; delete play.participants; delete play.text; });
    const sparseTimeline = buildBaseballTimeline(sparse);
    expect(() => baseballMarkers(sparseTimeline)).not.toThrow();
    expect(() => buildBaseballScoreboard(sparse, sparseTimeline, sparseTimeline.endMs * 0.5, options)).not.toThrow();
  });
});

describe('baseball replay: malformed series data in a recording', () => {
  const midGame = timeline.endMs * 0.5;
  const withSeriesCompetitors = (build) => {
    const recording = structuredClone(fixture);
    const series = recording.scoreboard.events[0].competitions[0].series;
    series.competitors = build(series.competitors);
    return recording;
  };
  const seriesOf = recording =>
    buildBaseballScoreboard(recording, timeline, midGame, options).events[0].competitions[0].series;

  it.each([
    ['an empty list', () => []],
    ['one competitor only', list => [list[0]]],
    ['only null entries', () => [null, undefined]],
    ['entries that are not objects', () => ['x', 7, true]],
    ['null entries mixed with the real ones', list => [null, ...list, undefined, 'x']],
  ])('does not throw, and does not give the result away, with %s', (_label, build) => {
    const recording = withSeriesCompetitors(build);
    let series;
    expect(() => { series = seriesOf(recording); }).not.toThrow();
    expect(series.completed).not.toBe(true);
    expect(String(series.summary ?? '')).not.toMatch(/wins series/i);
  });

  it('still shows the series as it stood before the game when null entries are mixed in', () => {
    const series = seriesOf(withSeriesCompetitors(list => [null, ...list, 'x']));
    expect(series.summary).toMatch(/leads series|tied/);
  });

  it.each([
    ['a non-list', 'x'],
    ['null', null],
    ['an object', { a: 1 }],
  ])('does not throw when the series competitors are %s', (_label, value) => {
    const recording = structuredClone(fixture);
    recording.scoreboard.events[0].competitions[0].series.competitors = value;
    expect(() => buildBaseballScoreboard(recording, timeline, midGame, options)).not.toThrow();
  });
});
