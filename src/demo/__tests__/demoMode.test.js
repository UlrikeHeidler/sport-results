import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, isDemoSearch, parseSpeed } from '../demoMode';

describe('isDemoSearch', () => {
  it('turns on only for the exact value "true"', () => {
    expect(isDemoSearch('?demo=true')).toBe(true);
    expect(isDemoSearch('?foo=1&demo=true')).toBe(true);
  });

  it.each([
    '', '?demo', '?demo=', '?demo=TRUE', '?demo=True', '?demo=1', '?demo=yes', '?demo=false',
    '?demo=true%00', '?demo=%3Cscript%3Ealert(1)%3C/script%3E', '?demo=true,true', '?Demo=true',
    `?demo=${'a'.repeat(20_000)}`,
  ])('ignores %s', search => {
    expect(isDemoSearch(search)).toBe(false);
  });

  it('does not throw on non-string input', () => {
    expect(isDemoSearch(undefined)).toBe(false);
    expect(isDemoSearch(null)).toBe(false);
  });
});

describe('parseSpeed', () => {
  it('accepts a normal number', () => {
    expect(parseSpeed('60')).toBe(60);
  });

  it.each([null, undefined, '', '   ', 'abc', 'NaN', 'Infinity', '-Infinity', '<script>', '0x', {}, 5])(
    'falls back to the default for %s',
    raw => {
      expect(parseSpeed(raw)).toBe(DEFAULT_SPEED);
    },
  );

  it('clamps extreme values instead of trusting them', () => {
    expect(parseSpeed('1e9')).toBe(MAX_SPEED);
    expect(parseSpeed('-5')).toBe(MIN_SPEED);
    expect(parseSpeed('0')).toBe(MIN_SPEED);
  });
});
