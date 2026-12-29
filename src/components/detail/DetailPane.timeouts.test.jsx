import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetailPane from './DetailPane';
import { useGameDetail } from '../../hooks/useGameDetail';

vi.mock('../game-tiles/GameTileFactory', () => ({
  default: ({ game }) => (
    <div data-testid="timeout-summary">
      {game.homeTeam.timeoutsRemaining}/{game.homeTeam.timeoutTotal}
    </div>
  ),
}));
vi.mock('./content/FootballDetailContent', () => ({ default: () => null }));
vi.mock('./content/BaseballDetailContent', () => ({ default: () => null }));
vi.mock('./content/HockeyDetailContent', () => ({ default: () => null }));
vi.mock('./content/BasketballDetailContent', () => ({ default: () => null }));
vi.mock('./content/SoccerDetailContent', () => ({ default: () => null }));
vi.mock('../../hooks/useGameDetail', () => ({
  useGameDetail: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

describe('football timeout counts in the detail pane', () => {
  it.each([
    ['nfl', 1, 2],
    ['fbs', 0, 1],
  ])('uses the %s overtime allowance', (league, remaining, total) => {
    const game = {
      id: 'football-overtime',
      league,
      status: { type: 'STATUS_OVERTIME', period: 6 },
      homeTeam: { id: 'home', name: 'Home', abbreviation: 'HOM', logo: '/home.png' },
      awayTeam: { id: 'away', name: 'Away', abbreviation: 'AWY', logo: '/away.png' },
    };
    const data = {
      header: {
        competitions: [{
          status: { period: 6, type: { state: 'in' } },
          competitors: [
            { homeAway: 'home', id: 'home', team: { displayName: 'Home Team' } },
            { homeAway: 'away', id: 'away', team: { displayName: 'Away Team' } },
          ],
        }],
      },
      plays: [{
        period: { number: 6 },
        type: { text: 'Timeout' },
        teamParticipants: [{ id: 'home', timeout: true }],
      }],
    };
    vi.mocked(useGameDetail).mockReturnValue({
      data,
      displayGame: game,
      loading: false,
      error: null,
    });

    render(<DetailPane game={game} colorCoding={false} onClose={() => {}} />);

    expect(screen.getByTestId('timeout-summary')).toHaveTextContent(`${remaining}/${total}`);
  });
});
