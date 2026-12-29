import { describe, expect, it } from 'vitest';
import { getPeriodLabel } from './periodLabels';

describe('getPeriodLabel', () => {
  it.each([
    ['nfl', 3, {}, '3rd Quarter'],
    ['nfl', 5, {}, '1st Overtime'],
    ['fbs', 6, { short: true }, '2OT'],
    ['nba', 4, {}, '4th Quarter'],
    ['ncaam', 1, {}, '1st Half'],
    ['ncaaw', 2, { short: true }, 'Q2'],
    ['ncaaw', 4, {}, '4th Quarter'],
    ['ncaaw', 5, {}, '1st Overtime'],
    ['ncaaw', 6, { short: true }, '2OT'],
    ['ncaam', 4, {}, '2nd Overtime'],
    ['nfl', 6, {}, '2nd Overtime'],
    ['nfl', 7, { short: true }, '3OT'],
    ['fcs', 8, {}, '4th Overtime'],
    ['nhl', 3, {}, '3rd Period'],
    ['nhl', 4, {}, 'Overtime'],
    ['nhl', 4, { seasonType: { type: 3, slug: 'post-season' } }, '1st Overtime'],
    ['nhl', 5, { seasonType: { type: 3, slug: 'post-season' } }, '2nd Overtime'],
    ['nhl', 5, { status: { type: 'STATUS_FINAL_SO' } }, 'Shootout'],
    ['nhl', 5, {}, 'Shootout'],
    ['mlb', 1, {}, '1st Inning'],
    ['wbc', 10, { halfInning: 'bottom' }, 'Bottom 10th Inning'],
    ['llws', 3, { halfInning: 'top', short: true }, 'Top 3rd'],
    ['mls', 1, {}, '1st Half'],
    ['uefa_euro', 2, { short: true }, '2H'],
    ['bundesliga1', 3, {}, '1st Extra Time'],
    ['fifa_world', 4, {}, '2nd Extra Time'],
    ['uefa_nations', 5, {}, 'Penalty Shootout'],
  ])('formats %s period %i as %s', (league, period, options, expected) => {
    expect(getPeriodLabel(league, period, options)).toBe(expected);
  });

  it.each([null, undefined, 0, -1, 'x', {}, Infinity])(
    'returns an empty label for invalid period %j',
    period => expect(getPeriodLabel('nhl', period)).toBe(''),
  );

  it('uses a generic readable fallback for an unknown league', () => {
    expect(getPeriodLabel('unknown', 2)).toBe('Period 2');
  });
});
