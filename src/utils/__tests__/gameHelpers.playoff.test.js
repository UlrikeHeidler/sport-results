import { describe, expect, it } from 'vitest';
import { isPlayoffSeasonType, isBowlSeasonType } from '../gameHelpers';

describe('NCAAF bowl vs playoff', () => {
  const post = (headline) => ({ type: 3, slug: 'post-season', headline });

  it('treats a regular bowl as bowl, not playoffs', () => {
    expect(isBowlSeasonType(post('Pop-Tarts Bowl'))).toBe(true);
    expect(isPlayoffSeasonType(post('Pop-Tarts Bowl'))).toBe(false);
  });

  it.each([
    'College Football Playoff Quarterfinal at the Rose Bowl Presented by Prudential',
    'College Football Playoff First Round Game',
  ])('treats %s as playoffs', (h) => {
    expect(isBowlSeasonType(post(h))).toBe(false);
    expect(isPlayoffSeasonType(post(h))).toBe(true);
  });

  it.each([[null], [undefined], [42], [{}], [['Bowl']], ['<img src=x onerror=alert(1)>']])(
    'hostile/missing headline %j is not a bowl and falls back to playoffs', (h) => {
      expect(isBowlSeasonType(post(h))).toBe(false);
      expect(isPlayoffSeasonType(post(h))).toBe(true);
    });

  it('does not mark non-postseason games with a bowl headline as playoffs', () => {
    expect(isPlayoffSeasonType({ type: 2, slug: 'regular-season', headline: 'X Bowl' })).toBe(false);
  });
});

describe('isPlayoffSeasonType', () => {
  it.each([
    [{ type: 3, slug: 'x' }],
    [{ type: 2, slug: 'playoffs' }],
    [{ type: 2, slug: 'post-season' }],
    [{ type: 13835, slug: 'western-conference-playoffs---round-one' }],
    [{ type: 13830, slug: 'mls-cup' }],
    [{ type: 13830, slug: 'MLS-Cup' }],
  ])('detects playoffs for %j', (st) => expect(isPlayoffSeasonType(st)).toBe(true));

  it.each([
    [null], [undefined], [{ type: 13846, slug: 'regular-season' }], [{ type: 1, slug: 'preseason' }],
    [{ type: 2, slug: 12345 }], [{ type: 2, slug: { toLowerCase: () => 'mls-cup' } }], [{ type: 2, slug: 'us-open-cup' }],
  ])(
    'rejects %j', (st) => expect(isPlayoffSeasonType(st)).toBe(false));
});
