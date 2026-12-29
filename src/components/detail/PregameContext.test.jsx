import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PregameContext from './PregameContext';
import { fetchTeamSchedule } from '../../services/teamSchedule';

vi.mock('../../services/teamSchedule', () => ({
  canShowTeamSchedule: vi.fn(() => true),
  fetchTeamSchedule: vi.fn(),
}));

const game = {
  id: 'event-1',
  league: 'nfl',
  awayTeam: { id: 'away1', name: 'Away Team', record: '8-2', ranking: 3 },
  homeTeam: { id: 'home1', name: 'Home Team', record: '7-3', ranking: 99 },
};

const result = (key, result, opponent, score) => ({
  key,
  result,
  date: new Date('2026-12-29T12:00:00Z').getTime(),
  opponent: { name: opponent, abbreviation: opponent.slice(0, 3).toUpperCase(), logo: `https://logos.example/${key}.png` },
  isHome: false,
  score: { own: score, opponent: score - 3 },
});

afterEach(() => vi.clearAllMocks());

describe('PregameContext', () => {
  it('shows team records, available ranks, and recent results for both teams', async () => {
    vi.mocked(fetchTeamSchedule).mockImplementation(({ teamId }) => Promise.resolve({
      recent: teamId === 'away1'
        ? [result('away-result', 'W', 'Rivals', 24)]
        : [result('home-result', 'L', 'Visitors', 17)],
    }));

    render(<PregameContext game={game} />);

    expect(screen.getByRole('heading', { name: 'Pre-game context' })).toBeInTheDocument();
    expect(screen.getByText('Loading recent form…')).toBeInTheDocument();
    const rival = await screen.findByRole('listitem', { name: /Win at Rivals/ });
    const visitors = screen.getByRole('listitem', { name: /Loss at Visitors/ });
    expect(rival.querySelector('img')).toHaveAttribute('src', 'https://logos.example/away-result.png');
    expect(visitors.querySelector('img')).toHaveAttribute('src', 'https://logos.example/home-result.png');
    expect(rival).not.toHaveTextContent(/\bW\b/);
    expect(visitors).not.toHaveTextContent(/\bL\b/);
    expect(rival.querySelector('time')).toHaveTextContent('12/29');
    expect(rival.querySelector('time')).toHaveAttribute('datetime', '2026-12-29T12:00:00.000Z');
    expect(screen.getByText('8-2')).toBeInTheDocument();
    expect(screen.getByText('Rank #3')).toBeInTheDocument();
    expect(screen.getByText('7-3')).toBeInTheDocument();
    expect(screen.queryByText('Rank #99')).not.toBeInTheDocument();
    expect(fetchTeamSchedule).toHaveBeenCalledTimes(2);
    expect(fetchTeamSchedule).toHaveBeenCalledWith(
      { league: 'nfl', teamId: 'away1' },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('states when a schedule request fails instead of presenting it as an empty result list', async () => {
    vi.mocked(fetchTeamSchedule)
      .mockRejectedValueOnce(new Error('Request failed'))
      .mockResolvedValueOnce({ recent: [] });

    render(<PregameContext game={game} />);

    await waitFor(() => {
      expect(screen.getByText('Recent form could not be loaded.')).toBeInTheDocument();
    });
    expect(screen.getByText('No recent results available.')).toBeInTheDocument();
  });

  it('safely renders a completed game without a result or score', async () => {
    vi.mocked(fetchTeamSchedule).mockImplementation(({ teamId }) => Promise.resolve({
      recent: teamId === 'away1'
        ? [{ key: 'away', result: null, opponent: { name: 'Rivals', abbreviation: 'RIV', logo: null }, isHome: true, score: null }]
        : [],
    }));

    render(<PregameContext game={game} />);

    const rival = await screen.findByRole('listitem', { name: /Result unavailable against Rivals/ });
    expect(rival).toHaveTextContent('RIV');
    expect(rival).not.toHaveTextContent('—');
  });

  it('uses a distinct full-card treatment for draws without rendering a W or L marker', async () => {
    vi.mocked(fetchTeamSchedule).mockImplementation(({ teamId }) => Promise.resolve({
      recent: teamId === 'away1'
        ? [result('draw', 'D', 'Rivals', 2)]
        : [],
    }));

    render(<PregameContext game={game} />);

    const draw = await screen.findByRole('listitem', { name: /Draw at Rivals/ });
    expect(draw).toHaveClass('pregame-form-result--d');
    expect(draw).toHaveTextContent('RIV');
    expect(draw).not.toHaveTextContent(/\bD\b/);
  });
});
