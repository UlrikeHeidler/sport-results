import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

const baseGame = {
  id: 'pills-1',
  league: 'nhl',
  date: '2026-04-20T20:00:00Z',
  status: { type: 'STATUS_SCHEDULED', state: 'pre', completed: false },
  broadcast: 'ESPN',
  awayTeam: { id: '1', name: 'Away Team', abbreviation: 'AWY', score: 0, logo: '' },
  homeTeam: { id: '2', name: 'Home Team', abbreviation: 'HOM', score: 0, logo: '' },
};

const headerOf = (game, props = {}) => {
  const { container } = render(<BaseGameTile game={game} {...props} />);
  return container.querySelector('.game-header');
};
const pillsOf = header => header.querySelector(':scope > .league-pills');
const texts = pills => [...pills.children].map(child => child.textContent);

describe('the league pill and its badges in the tile header', () => {
  it('form one group, the first thing in the header, led by the league pill', () => {
    const header = headerOf({
      ...baseGame,
      seasonType: { type: 3, slug: 'post-season' },
      series: { summary: 'BOS leads series 2-1' },
    }, { onToggleDetailMode: vi.fn(), onTogglePin: vi.fn() });

    const pills = pillsOf(header);
    expect(pills).not.toBeNull();
    expect(header.firstElementChild).toBe(pills);
    expect(pills.firstElementChild).toHaveClass('league-badge');
    expect(texts(pills)).toEqual(['nhl', 'PLAYOFFS', 'BOS leads series 2-1']);
    expect([...pills.children].slice(1).every(child => child.classList.contains('season-phase-badge'))).toBe(true);
  });

  it('keep the broadcaster, detail button and pin outside the group, after it', () => {
    const header = headerOf({ ...baseGame, seasonType: { type: 3, slug: 'post-season' } },
      { onToggleDetailMode: vi.fn(), onTogglePin: vi.fn() });
    const pills = pillsOf(header);

    for (const selector of ['.broadcast-info', '.detail-btn', '.pin-btn']) {
      const outside = header.querySelector(selector);
      expect(outside, selector).not.toBeNull();
      expect(pills.contains(outside), selector).toBe(false);
      expect(pills.compareDocumentPosition(outside) & Node.DOCUMENT_POSITION_FOLLOWING, selector).toBeTruthy();
    }
  });

  it('are just the league pill when there is nothing to add', () => {
    const header = headerOf(baseGame);
    expect(texts(pillsOf(header))).toEqual(['nhl']);
  });

  it('include the "not needed" badge of a game that will not be played', () => {
    const header = headerOf({
      ...baseGame,
      league: 'mlb',
      seasonType: { type: 3, slug: 'post-season' },
      series: { completed: true, summary: 'MIL wins series 4-1' },
    });
    expect(texts(pillsOf(header))).toEqual(['mlb', 'PLAYOFFS', 'MIL wins series 4-1', 'NOT NEEDED']);
  });

  it('include the round of a Little League game, right after the playoffs badge', () => {
    const header = headerOf({
      ...baseGame,
      league: 'llws',
      seasonType: { type: 3, slug: 'post-season', headline: 'Little League Baseball World Series - Championship' },
    });
    expect(texts(pillsOf(header))).toEqual(['llws', 'PLAYOFFS', 'Championship']);
  });

  it('keep the league pill clickable inside the group when the league has standings', () => {
    const header = headerOf({ ...baseGame, league: 'nba', seasonType: { type: 3, slug: 'post-season' } });
    const first = pillsOf(header).firstElementChild;
    expect(first.tagName).toBe('BUTTON');
    expect(first).toHaveClass('league-badge');
  });

  it('render hostile series text as plain text inside the group', () => {
    const hostile = '<img src=x onerror=alert(1)>"><script>alert(1)</script>';
    const header = headerOf({ ...baseGame, series: { summary: hostile } });
    expect(pillsOf(header).lastElementChild.textContent).toBe(hostile);
    expect(header.querySelector('img[src="x"]')).toBeNull();
    expect(header.querySelector('script')).toBeNull();
  });
});
