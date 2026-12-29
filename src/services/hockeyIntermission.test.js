import { describe, expect, it } from 'vitest';
import {
  formatIntermissionEstimate,
  getDemoIntermissionSecondsRemaining,
  getNhlIntermissionSecondsRemaining,
} from './hockeyIntermission';

const game = {
  league: 'nhl',
  seasonType: { type: 2, slug: 'regular-season' },
  status: { type: 'STATUS_END_PERIOD', period: 2, completed: false },
};

describe('hockey intermission estimates', () => {
  it('estimates live return time from the current period-end wallclock', () => {
    const now = Date.parse('2026-12-29T02:00:00Z');
    const plays = [{
      period: { number: 2 },
      type: { text: 'Period End' },
      wallclock: '2026-12-29T01:48:00Z',
    }];
    const seconds = getNhlIntermissionSecondsRemaining(game, plays, now);

    expect(seconds).toBe(5 * 60);
    expect(formatIntermissionEstimate(seconds, game.status, game.seasonType))
      .toBe('3rd Period starting in ~5 min');
  });

  it('ignores missing, stale, and mismatched period-end plays', () => {
    const now = Date.parse('2026-12-29T02:00:00Z');

    expect(getNhlIntermissionSecondsRemaining(game, [], now)).toBeNull();
    expect(getNhlIntermissionSecondsRemaining(game, [{
      period: { number: 1 },
      type: { text: 'Period End' },
      wallclock: '2026-12-29T01:59:00Z',
    }], now)).toBeNull();
    expect(getNhlIntermissionSecondsRemaining(game, [{
      period: { number: 2 },
      type: { text: 'Period End' },
      wallclock: '2026-12-28T20:00:00Z',
    }], now)).toBeNull();
  });

  it('uses the recorded next-period start and replay speed in demo mode', () => {
    const timeline = {
      steps: [
        { t: 1000, play: { type: { text: 'Period End' }, period: { number: 2 } } },
        { t: 1_021_000, play: { type: { text: 'Period Start' }, period: { number: 3 } } },
      ],
    };

    expect(getDemoIntermissionSecondsRemaining(timeline, 0, 601_000, 10)).toBe(42);
  });
});
