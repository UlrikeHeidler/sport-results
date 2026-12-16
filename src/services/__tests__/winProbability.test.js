import { describe, expect, it } from 'vitest';
import {
  MAX_WIN_PROB_ENTRIES,
  buildWinProbabilityHistory,
  mergeWinProbHistory,
} from '../winProbability';

const play = (id, period, clock) => ({
  id: String(id),
  period: { number: period },
  clock: { displayValue: clock },
});

const makeSummary = () => ({
  plays: [play('p1', 1, '20:00'), play('p2', 1, '11:35'), play('p3', 2, '15:38')],
  winprobability: [
    { playId: 'p1', homeWinPercentage: 0.994, awayWinPercentage: 0.006 },
    { playId: 'p2', homeWinPercentage: 0.5 },
    { playId: 'p3', homeWinPercentage: 0.25, awayWinPercentage: 0.75 },
  ],
});

describe('buildWinProbabilityHistory', () => {
  it('maps each entry to elapsed game time using the league\'s period length', () => {
    const history = buildWinProbabilityHistory(makeSummary(), 'ncaam');
    expect(history.map(entry => entry.time)).toEqual([0, 505, 1200 + 262]);
    expect(history[0].home).toBeCloseTo(99.4);
    expect(history[0].playId).toBe('p1');
  });

  it('derives the away percentage when ESPN omits it', () => {
    const [, middle] = buildWinProbabilityHistory(makeSummary(), 'ncaam');
    expect(middle.away).toBeCloseTo(50);
  });

  it('returns an empty history for malformed summaries', () => {
    for (const bad of [null, undefined, 'x', 42, [], {}, { plays: [] }, { winprobability: [] },
      { plays: 'x', winprobability: 'y' }, { plays: {}, winprobability: {} }]) {
      expect(buildWinProbabilityHistory(bad, 'ncaam')).toEqual([]);
    }
  });

  it('skips entries with invalid probabilities, unknown plays or unusable clocks', () => {
    const summary = {
      plays: [
        play('ok', 1, '10:00'),
        play('badclock', 1, '<img src=x onerror=alert(1)>'),
        play('badperiod', 'two', '10:00'),
        { id: 'noclock', period: { number: 1 } },
        null,
      ],
      winprobability: [
        { playId: 'ok', homeWinPercentage: 0.6 },
        { playId: 'ok', homeWinPercentage: 1.5 },
        { playId: 'ok', homeWinPercentage: -0.1 },
        { playId: 'ok', homeWinPercentage: '0.5' },
        { playId: 'ok', homeWinPercentage: NaN },
        { playId: 'ok', homeWinPercentage: null },
        { playId: 'missing', homeWinPercentage: 0.5 },
        { playId: 'badclock', homeWinPercentage: 0.5 },
        { playId: 'badperiod', homeWinPercentage: 0.5 },
        { playId: 'noclock', homeWinPercentage: 0.5 },
        { homeWinPercentage: 0.5 },
        null,
        'string',
      ],
    };
    const history = buildWinProbabilityHistory(summary, 'ncaam');
    expect(history).toHaveLength(1);
    expect(history[0].home).toBeCloseTo(60);
  });

  it('caps an oversized payload and keeps the most recent entries', () => {
    const count = MAX_WIN_PROB_ENTRIES * 5;
    const summary = {
      plays: Array.from({ length: count }, (_, i) => play(`p${i}`, 1, '10:00')),
      winprobability: Array.from({ length: count }, (_, i) => ({ playId: `p${i}`, homeWinPercentage: 0.5 })),
    };
    const history = buildWinProbabilityHistory(summary, 'ncaam');
    expect(history).toHaveLength(MAX_WIN_PROB_ENTRIES);
    expect(history.at(-1).playId).toBe(`p${count - 1}`);
  });

  it('ignores prototype-polluting ids without throwing', () => {
    const summary = {
      plays: [play('__proto__', 1, '10:00'), play('constructor', 1, '10:00')],
      winprobability: [
        { playId: '__proto__', homeWinPercentage: 0.5 },
        { playId: 'constructor', homeWinPercentage: 0.5 },
      ],
    };
    expect(() => buildWinProbabilityHistory(summary, 'ncaam')).not.toThrow();
    expect({}.polluted).toBeUndefined();
  });
});

describe('mergeWinProbHistory', () => {
  it('keeps a play that exists in both lists once, preferring the loaded history', () => {
    const seeded = [{ playId: 'a', time: 10, home: 50 }, { playId: 'b', time: 20, home: 60 }];
    const live = [{ playId: 'b', time: 20, home: 99 }, { playId: 'c', time: 30, home: 70 }];
    const merged = mergeWinProbHistory(seeded, live);
    expect(merged.map(entry => entry.playId)).toEqual(['a', 'b', 'c']);
    expect(merged[1].home).toBe(60);
  });

  it('keeps live entries when nothing could be loaded and orders by game time', () => {
    const live = [{ playId: 'b', time: 20 }, { playId: 'a', time: 10 }];
    expect(mergeWinProbHistory([], live).map(entry => entry.playId)).toEqual(['a', 'b']);
  });

  it('never grows past the entry cap', () => {
    const seeded = Array.from({ length: MAX_WIN_PROB_ENTRIES }, (_, i) => ({ playId: `s${i}`, time: i }));
    const live = Array.from({ length: 50 }, (_, i) => ({ playId: `l${i}`, time: MAX_WIN_PROB_ENTRIES + i }));
    expect(mergeWinProbHistory(seeded, live)).toHaveLength(MAX_WIN_PROB_ENTRIES);
  });
});
