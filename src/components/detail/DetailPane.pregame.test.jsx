import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetailPane from './DetailPane';
import { useGameDetail } from '../../hooks/useGameDetail';
import { fetchTeamSchedule } from '../../services/teamSchedule';

vi.mock('../game-tiles/GameTileFactory', () => ({ default: () => null }));
vi.mock('./content/FootballDetailContent', () => ({ default: () => null }));
vi.mock('./content/BaseballDetailContent', () => ({ default: () => null }));
vi.mock('./content/HockeyDetailContent', () => ({ default: () => null }));
vi.mock('./content/BasketballDetailContent', () => ({ default: () => null }));
vi.mock('./content/SoccerDetailContent', () => ({ default: () => null }));
vi.mock('../../hooks/useGameDetail', () => ({
  useGameDetail: vi.fn(game => ({ data: null, displayGame: game, loading: false, error: null })),
}));
vi.mock('../../services/teamSchedule', async importOriginal => ({
  ...(await importOriginal()),
  fetchTeamSchedule: vi.fn().mockResolvedValue({ recent: [] }),
}));

const makeGame = status => ({
  id: 'event-1',
  league: 'nfl',
  status: { type: status },
  awayTeam: { id: 'away1', name: 'Away Team' },
  homeTeam: { id: 'home1', name: 'Home Team' },
});

const renderPane = game => render(
  <DetailPane game={game} colorCoding onClose={() => {}} />
);

afterEach(() => vi.clearAllMocks());

describe('DetailPane pre-game context', () => {
  it('shows pre-game context for a scheduled game', async () => {
    renderPane(makeGame('STATUS_SCHEDULED'));

    expect(screen.getByRole('heading', { name: 'Pre-game context' })).toBeInTheDocument();
    await waitFor(() => expect(fetchTeamSchedule).toHaveBeenCalledTimes(2));
  });

  it.each(['STATUS_IN_PROGRESS', 'STATUS_FINAL'])(
    'does not show pre-game context or load recent form for %s',
    status => {
      renderPane(makeGame(status));

      expect(screen.queryByRole('heading', { name: 'Pre-game context' })).not.toBeInTheDocument();
      expect(fetchTeamSchedule).not.toHaveBeenCalled();
    }
  );
});
