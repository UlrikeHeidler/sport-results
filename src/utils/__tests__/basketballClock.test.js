import { describe, expect, it } from 'vitest';
import {
  getBasketballElapsedSeconds,
  getBasketballLayout,
  parseClockSeconds,
} from '../basketballClock';

describe('getBasketballElapsedSeconds', () => {
  it('uses 20-minute halves for men\'s college basketball', () => {
    // 11:29 left in the first half = 8:31 played
    expect(getBasketballElapsedSeconds('ncaam', 1, 689)).toBe(511);
    // 15:38 left in the second half = 4:22 into it, after a full 20-minute half
    expect(getBasketballElapsedSeconds('ncaam', 2, 938)).toBe(1200 + 262);
  });

  it('uses 10-minute quarters for women\'s college basketball', () => {
    expect(getBasketballElapsedSeconds('ncaaw', 1, 174)).toBe(426);
    expect(getBasketballElapsedSeconds('ncaaw', 3, 223)).toBe(1200 + 377);
  });

  it('uses 12-minute quarters for the NBA and for unknown leagues', () => {
    expect(getBasketballElapsedSeconds('nba', 2, 360)).toBe(1080);
    expect(getBasketballElapsedSeconds('some-basketball', 2, 360)).toBe(1080);
    expect(getBasketballLayout(undefined)).toEqual({ periods: 4, seconds: 720 });
  });

  it('treats periods after regulation as five-minute overtimes', () => {
    expect(getBasketballElapsedSeconds('ncaam', 3, 300)).toBe(2400);
    expect(getBasketballElapsedSeconds('ncaam', 3, 0)).toBe(2700);
    expect(getBasketballElapsedSeconds('nba', 6, 150)).toBe(2880 + 300 + 150);
  });

  it('stays inside the period for hostile clock and period values', () => {
    // A clock longer than the period must not produce negative elapsed time
    expect(getBasketballElapsedSeconds('ncaam', 1, 99999)).toBe(0);
    expect(getBasketballElapsedSeconds('ncaam', 1, -5)).toBe(0);
    for (const bad of [NaN, Infinity, null, undefined, {}, [], '<img src=x onerror=alert(1)>']) {
      expect(getBasketballElapsedSeconds('ncaam', 1, bad)).toBe(0);
    }
    for (const bad of [NaN, null, undefined, -3, 'x', 1.5, {}]) {
      const value = getBasketballElapsedSeconds('ncaam', bad, 600);
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
    }
    // An absurd period number is capped instead of producing an enormous time
    expect(getBasketballElapsedSeconds('ncaam', 1e9, 0)).toBeLessThan(10000);
  });
});

describe('parseClockSeconds', () => {
  it('parses minutes:seconds, seconds-only and numeric clocks', () => {
    expect(parseClockSeconds('11:35')).toBe(695);
    expect(parseClockSeconds('0:45.3')).toBe(45);
    expect(parseClockSeconds('45.3')).toBeCloseTo(45.3);
    expect(parseClockSeconds(120)).toBe(120);
  });

  it('rejects anything that is not a plausible clock', () => {
    for (const bad of [
      '', 'abc', '1:2:3', '-5', '--', '<script>', '"><script>', ['java', 'script:alert(1)'].join(''),
      '9'.repeat(10000), '1:'.repeat(5000), NaN, Infinity, -1, null, undefined, {}, [], true,
    ]) {
      expect(parseClockSeconds(bad)).toBeNull();
    }
  });
});
