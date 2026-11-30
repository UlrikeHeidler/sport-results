import { describe, expect, it } from 'vitest';
import { isPlayoffSeasonType } from '../gameHelpers';

describe('isPlayoffSeasonType', () => {
  it.each([
    [{ type: 3, slug: 'x' }],
    [{ type: 2, slug: 'playoffs' }],
    [{ type: 2, slug: 'post-season' }],
    [{ type: 13835, slug: 'western-conference-playoffs---round-one' }],
  ])('detects playoffs for %j', (st) => expect(isPlayoffSeasonType(st)).toBe(true));

  it.each([[null], [undefined], [{ type: 13846, slug: 'regular-season' }], [{ type: 1, slug: 'preseason' }]])(
    'rejects %j', (st) => expect(isPlayoffSeasonType(st)).toBe(false));
});
