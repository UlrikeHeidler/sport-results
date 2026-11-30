import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

describe('BaseGameTile favorite star', () => {
  const finishedGame = {
    id: 'fav-game',
    league: 'NBA',
    date: '2026-10-10T20:00:00Z',
    status: { type: 'STATUS_FINAL', state: 'post', completed: true },
    awayTeam: { id: '1', name: 'Away Team', abbreviation: 'AWY', score: 90, logo: '/a.png' },
    homeTeam: { id: '2', name: 'Home Team', abbreviation: 'HOM', score: 95, logo: '/h.png' },
  };
  const liveGame = {
    ...finishedGame,
    status: { type: 'STATUS_IN_PROGRESS', state: 'in', completed: false },
  };

  it('shows a bright red star with a dark outline right before the pin', () => {
    const { container } = render(
      <BaseGameTile game={liveGame} colorCoding={false} showTeamForm={false} isFavorite onTogglePin={() => {}} />
    );
    const header = container.querySelector('.game-header');
    const star = header.querySelector('.favorite-star');
    expect(star).not.toBeNull();
    expect(star).toHaveAttribute('aria-label', 'Favorite team');

    const polygon = star.querySelector('polygon');
    expect(polygon.getAttribute('fill')).toBe('#ff1f1f');
    expect(polygon.getAttribute('stroke')).toBe('#222');
    expect(star.nextElementSibling).toBe(header.querySelector('.pin-btn'));
  });

  it('also renders a mobile star next to the mobile pin', () => {
    const { container } = render(
      <BaseGameTile game={liveGame} colorCoding={false} showTeamForm={false} isFavorite onTogglePin={() => {}} />
    );
    const mobileStar = container.querySelector('.teams .favorite-star--mobile');
    expect(mobileStar).not.toBeNull();
    expect(mobileStar.nextElementSibling).toBe(container.querySelector('.teams .pin-btn--mobile'));
  });

  it('keeps the star on finished games, where the pin button is hidden', () => {
    const { container } = render(
      <BaseGameTile game={finishedGame} colorCoding={false} showTeamForm={false} isFavorite onTogglePin={() => {}} />
    );
    expect(container.querySelector('.favorite-star')).not.toBeNull();
    expect(container.querySelector('.pin-btn')).toBeNull();
  });

  it('shows no star when no favorite team plays', () => {
    const { container } = render(
      <BaseGameTile game={liveGame} colorCoding={false} showTeamForm={false} onTogglePin={() => {}} />
    );
    expect(container.querySelector('.favorite-star')).toBeNull();
  });
});
