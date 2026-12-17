import { describe, expect, it } from 'vitest';
import { buildDemoUrl } from '../demoUrl';
import { isDemoSearch } from '../demoMode';

const BASE = 'https://localhost:5173/sport-results/';

describe('buildDemoUrl', () => {
  it('adds demo=true and keeps the origin, path, other values and hash', () => {
    const url = new URL(buildDemoUrl(`${BASE}?keep=1#section`, { enabled: true }));
    expect(url.origin).toBe('https://localhost:5173');
    expect(url.pathname).toBe('/sport-results/');
    expect(url.searchParams.get('keep')).toBe('1');
    expect(url.hash).toBe('#section');
    expect(isDemoSearch(url.search)).toBe(true);
  });

  it('removes demo and speed when switching off, and nothing else', () => {
    const url = new URL(buildDemoUrl(`${BASE}?demo=true&speed=60&keep=1`, { enabled: false }));
    expect(url.search).toBe('?keep=1');
  });

  it('does not stack duplicate demo or speed values', () => {
    const url = new URL(buildDemoUrl(`${BASE}?demo=false&demo=true&speed=5&speed=9`, { enabled: true, speed: 60 }));
    expect(url.searchParams.getAll('demo')).toEqual(['true']);
    expect(url.searchParams.getAll('speed')).toEqual(['60']);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, '60', null, undefined, {}])(
    'never writes a non-finite or non-numeric speed (%s)',
    speed => {
      expect(new URL(buildDemoUrl(BASE, { enabled: true, speed })).searchParams.has('speed')).toBe(false);
    },
  );

  it('keeps hostile query values encoded and on the same origin', () => {
    const hostile = `${BASE}?x=${encodeURIComponent('"><script>alert(1)</script>')}&redirect=${encodeURIComponent('https://evil.example')}`;
    const built = buildDemoUrl(hostile, { enabled: true });
    expect(new URL(built).origin).toBe('https://localhost:5173');
    expect(built).not.toContain('<script>');
    expect(new URL(built).searchParams.get('x')).toBe('"><script>alert(1)</script>');
  });

  it('refuses an unparseable address instead of guessing', () => {
    expect(() => buildDemoUrl('not a url', { enabled: true })).toThrow();
  });
});
