import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

const game = {
  id: 'g1',
  league: 'nba',
  date: '2026-10-10T20:00:00Z',
  status: { type: 'STATUS_SCHEDULED', state: 'pre', completed: false },
  awayTeam: { id: '1', name: 'Away Team', abbreviation: 'AWY', logo: 'https://a.espncdn.com/a.png' },
  homeTeam: { id: '2', name: 'Home Team', abbreviation: 'HOM', logo: 'https://a.espncdn.com/h.png' },
};

describe('BaseGameTile team click (detail view)', () => {
  it('opens the schedule for the clicked team, with the keyboard too', () => {
    const onTeamClick = vi.fn();
    render(<BaseGameTile game={game} isInDetailMode onTeamClick={onTeamClick} />);

    fireEvent.click(screen.getByRole('button', { name: 'Show Home Team schedule' }));
    expect(onTeamClick).toHaveBeenLastCalledWith(expect.objectContaining({ id: '2' }));

    fireEvent.keyDown(screen.getByRole('button', { name: 'Show Away Team schedule' }), { key: 'Enter' });
    expect(onTeamClick).toHaveBeenLastCalledWith(expect.objectContaining({ id: '1' }));
    expect(onTeamClick).toHaveBeenCalledTimes(2);
  });

  it('is not clickable in the normal tile view, even when a handler is passed', () => {
    const onTeamClick = vi.fn();
    const { container } = render(<BaseGameTile game={game} onTeamClick={onTeamClick} />);
    expect(screen.queryByRole('button', { name: /schedule/ })).toBeNull();
    fireEvent.click(container.querySelector('.team-info'));
    expect(onTeamClick).not.toHaveBeenCalled();
  });

  it('is not clickable without a handler or without a team id', () => {
    render(<BaseGameTile game={game} isInDetailMode />);
    expect(screen.queryByRole('button', { name: /schedule/ })).toBeNull();

    const noId = { ...game, homeTeam: { ...game.homeTeam, id: undefined }, awayTeam: { ...game.awayTeam, id: null } };
    render(<BaseGameTile game={noId} isInDetailMode onTeamClick={() => {}} />);
    expect(screen.queryByRole('button', { name: /schedule/ })).toBeNull();
  });
});
