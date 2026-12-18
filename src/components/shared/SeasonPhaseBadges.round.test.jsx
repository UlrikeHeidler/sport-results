import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SeasonPhaseBadges from './SeasonPhaseBadges';
import { getRoundName } from '../../utils/gameHelpers';

const PREFIX = 'Little League Baseball World Series - ';
const game = (league, headline) => ({
  league,
  seasonType: { type: 3, slug: 'post-season', headline },
});
const badges = (g) => {
  const { container, unmount } = render(<SeasonPhaseBadges game={g} color="#002D72" />);
  const texts = [...container.querySelectorAll('.season-phase-badge')].map(badge => badge.textContent);
  unmount();
  return texts;
};

describe('the round of a Little League World Series game', () => {
  it.each([
    'Opening Round', 'Double Elimination', 'Elimination Game', 'International Championship',
    'United States Championship', 'Consolation Game', 'Championship',
  ])('shows "%s" next to the playoffs badge', (round) => {
    expect(badges(game('LLWS', PREFIX + round))).toEqual(['PLAYOFFS', round]);
  });

  it('shows the round for the league in any letter case', () => {
    expect(badges(game('llws', PREFIX + 'Championship'))).toEqual(['PLAYOFFS', 'Championship']);
  });

  it('shows no round badge when ESPN sends no headline', () => {
    for (const headline of [undefined, null, '', '   ', 42, {}, ['Championship']]) {
      expect(badges(game('LLWS', headline))).toEqual(['PLAYOFFS']);
    }
  });

  it('does not show a round for leagues that did not ask for it, even with the same headline', () => {
    for (const league of ['MLB', 'WBC', 'NHL', 'FBS', 'BUNDESLIGA1', 'constructor', '__proto__', '', undefined]) {
      expect(badges(game(league, PREFIX + 'Championship')).filter(text => /championship/i.test(text))).toEqual([]);
    }
  });

  it('shows hostile and oversized headlines as short plain text', () => {
    const hostile = `<img src=x onerror=alert(1)>"><script>alert(1)</script>${'x'.repeat(10_000)}`;
    const { container } = render(<SeasonPhaseBadges game={game('LLWS', PREFIX + hostile)} color="#000" />);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    const round = [...container.querySelectorAll('.season-phase-badge')][1];
    expect(round.textContent.startsWith('<img src=x')).toBe(true);
    expect(round.textContent.length).toBeLessThanOrEqual(40);
  });
});

describe('getRoundName', () => {
  it.each([
    [{ headline: PREFIX + 'Championship' }, 'Championship'],
    [{ headline: 'No separator here' }, 'No separator here'],
    [{ headline: 'A - B - Final Round' }, 'Final Round'],
    [{ headline: '  Spaced   -   Out   Round  ' }, 'Out Round'],
    [{ headline: 'Trailing - ' }, ''],
    [{ headline: ' - ' }, ''],
    [{ headline: '' }, ''],
    [{}, ''], [null, ''], [undefined, ''], ['Championship', ''], [7, ''],
    [{ headline: null }, ''], [{ headline: 5 }, ''], [{ headline: ['x'] }, ''],
  ])('reads %j as "%s"', (seasonType, expected) => {
    expect(getRoundName(seasonType)).toBe(expected);
  });
});
