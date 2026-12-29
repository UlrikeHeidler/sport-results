import { describe, expect, it } from 'vitest';
import {
  formatHalftimeEstimate,
  getDemoHalftimeSecondsRemaining,
  getHalftimeDurationSeconds,
  getHalftimeSecondsRemaining,
  isHalftimeEstimateApplicable,
} from './halftimeEstimate';

const game = (league, statusPeriod, seasonType = { type: 2, slug: 'regular-season' }) => ({
  league,
  seasonType,
  status: { type: 'STATUS_HALFTIME', period: statusPeriod, completed: false },
});

describe('halftime estimate durations', () => {
  it.each([
    ['mls', 15 * 60],
    ['nfl', 13 * 60],
    ['fbs', 20 * 60],
    ['fcs', 20 * 60],
    ['nba', 15 * 60],
    ['ncaam', 15 * 60],
    ['ncaaw', 15 * 60],
  ])('uses the %s halftime duration', (league, seconds) => {
    const period = league === 'mls' ? 1 : league === 'ncaam' ? 1 : league === 'nfl' || league === 'fbs' || league === 'fcs' ? 2 : 2;
    expect(getHalftimeDurationSeconds(game(league, period))).toBe(seconds);
  });

  it('uses the longer Super Bowl halftime estimate', () => {
    expect(getHalftimeDurationSeconds(game('nfl', 2, {
      type: 3,
      slug: 'post-season',
      headline: 'Super Bowl LX',
    }))).toBe(30 * 60);
  });
});

describe('live halftime estimate', () => {
  it('uses football end-of-half play timestamps from ESPN drives', () => {
    const now = Date.parse('2026-12-29T02:00:00Z');
    const halftimeGame = game('nfl', 2);
    const summary = {
      drives: {
        previous: [{
          plays: [{
            period: { number: 2 },
            type: { text: 'End of Half' },
            wallclock: '2026-12-29T01:54:00Z',
          }],
        }],
      },
    };

    expect(getHalftimeSecondsRemaining(halftimeGame, summary, now)).toBe(7 * 60);
    expect(formatHalftimeEstimate(7 * 60, halftimeGame)).toBe('3rd Quarter starting in ~7 min');
  });

  it('uses soccer halftime commentary timestamps', () => {
    const halftimeGame = game('mls', 1);
    const summary = {
      commentary: [{
        play: {
          period: { number: 1 },
          type: { text: 'Halftime' },
          wallclock: '2026-12-29T01:50:00Z',
        },
      }],
    };
    const now = Date.parse('2026-12-29T02:00:00Z');

    expect(getHalftimeSecondsRemaining(halftimeGame, summary, now)).toBe(5 * 60);
    expect(formatHalftimeEstimate(5 * 60, halftimeGame)).toBe('2nd Half starting in ~5 min');
  });

  it('supports NCAAM halftime after the first half, not a later quarter break', () => {
    const halftimeGame = game('ncaam', 1);
    const summary = {
      plays: [{
        period: { number: 1 },
        type: { text: 'End Period' },
        wallclock: '2026-12-29T01:50:00Z',
      }],
    };

    expect(getHalftimeSecondsRemaining(halftimeGame, summary, Date.parse('2026-12-29T01:55:00Z')))
      .toBe(10 * 60);
    expect(formatHalftimeEstimate(10 * 60, halftimeGame)).toBe('2nd Half starting in ~10 min');
  });

  it.each([
    ['quarter break', { type: 'STATUS_END_PERIOD', period: 2 }],
    ['extra-time halftime', { type: 'STATUS_HALFTIME_ET', period: 3 }],
    ['wrong basketball period', { type: 'STATUS_HALFTIME', period: 1 }],
  ])('does not estimate a %s', (_label, status) => {
    expect(isHalftimeEstimateApplicable({ ...game('nba', 2), status })).toBe(false);
  });

  it('does not estimate an NHL intermission or an unrelated league halftime', () => {
    expect(isHalftimeEstimateApplicable(game('nhl', 2))).toBe(false);
    expect(isHalftimeEstimateApplicable(game('mlb', 1))).toBe(false);
  });

  it('ignores missing or stale end-of-half timestamps', () => {
    const halftimeGame = game('mls', 1);
    const now = Date.parse('2026-12-29T02:00:00Z');

    expect(getHalftimeSecondsRemaining(halftimeGame, { keyEvents: [] }, now)).toBeNull();
    expect(getHalftimeSecondsRemaining(halftimeGame, {
      keyEvents: [{
        period: { number: 1 },
        type: { text: 'Halftime' },
        wallclock: '2026-12-28T20:00:00Z',
      }],
    }, now)).toBeNull();
  });
});

describe('demo halftime estimate', () => {
  it('uses the recorded restart delay and replay speed', () => {
    const halftimeGame = game('nfl', 2);
    const steps = [
      { t: 1000, play: { type: { text: 'End of Half' }, period: { number: 2 } } },
      { t: 1_021_000, play: { type: { text: 'Kickoff' }, period: { number: 3 } } },
    ];

    expect(getDemoHalftimeSecondsRemaining(steps, 0, 601_000, 10, halftimeGame)).toBe(42);
    expect(getDemoHalftimeSecondsRemaining(steps, 0, 601_000, 10, game('nba', 2))).toBeNull();
  });
});
