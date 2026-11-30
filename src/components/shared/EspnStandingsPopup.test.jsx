import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EspnStandingsPopup from './EspnStandingsPopup';
import { fetchEspnStandings } from '../../services/espnStandings';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn() }));

describe('EspnStandingsPopup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const game = {
    id: 'game-1',
    league: 'NBA',
    awayTeam: { id: '1' },
    homeTeam: { id: '2' },
  };

  it('shows the teams’ group table and bolds both matchup teams', async () => {
    fetchEspnStandings.mockResolvedValue([{
      id: '2',
      name: 'Central',
      rows: [
        { id: '1', name: 'Away Team', rank: 1, wins: 10, losses: 2, winPercentage: 0.833, gamesBehind: 0, isMatchupTeam: true },
        { id: '3', name: 'Other Team', rank: 2, wins: 8, losses: 4, winPercentage: 0.667, gamesBehind: 2, isMatchupTeam: false },
        { id: '2', name: 'Home Team', rank: 3, wins: 6, losses: 6, winPercentage: 0.5, gamesBehind: 4, isMatchupTeam: true },
      ],
    }]);

    render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Away Team/ })).toHaveClass('standings-matchup-team');
    expect(screen.getByRole('row', { name: /Other Team/ })).not.toHaveClass('standings-matchup-team');
    expect(screen.getByRole('row', { name: /Home Team/ })).toHaveClass('standings-matchup-team');
  });

  it('renders draw and points columns for league-points tables', async () => {
    fetchEspnStandings.mockResolvedValue([{
      id: '1',
      name: 'Bundesliga',
      tableFormat: 'points',
      rows: [{
        id: '1',
        name: 'Away Team',
        rank: 1,
        wins: 7,
        draws: 3,
        losses: 1,
        points: 24,
        isMatchupTeam: true,
      }],
    }]);

    render(
      <EspnStandingsPopup
        game={{ ...game, league: 'BUNDESLIGA1' }}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByRole('columnheader', { name: 'D' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'PTS' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'PCT' })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Away Team/ }))
        .getAllByRole('cell')
        .map(cell => cell.textContent),
    ).toEqual(['1', '7', '3', '1', '24']);
  });

  it('displays API errors and closes from the upper-left button', async () => {
    const onClose = vi.fn();
    fetchEspnStandings.mockRejectedValue(new Error('Standings service unavailable.'));

    render(<EspnStandingsPopup game={game} onClose={onClose} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Standings service unavailable.');
    fireEvent.click(screen.getByRole('button', { name: 'Close standings' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes when the backdrop is clicked but stays open when the popup is clicked', () => {
    const onClose = vi.fn();
    fetchEspnStandings.mockResolvedValue([]);

    render(<EspnStandingsPopup game={game} onClose={onClose} />);

    const backdrop = document.querySelector('.standings-modal-backdrop');
    const popup = screen.getByRole('dialog');
    fireEvent.click(popup);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows a loading state while the standings request is pending', async () => {
    let resolveRequest;
    fetchEspnStandings.mockReturnValue(new Promise(resolve => {
      resolveRequest = resolve;
    }));

    render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading standings');
    resolveRequest([]);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});
