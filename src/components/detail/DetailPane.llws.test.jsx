import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetailPane from './DetailPane';

vi.mock('../game-tiles/GameTileFactory', () => ({ default: () => null }));
vi.mock('./content/FootballDetailContent', () => ({ default: () => 'football-detail' }));
vi.mock('./content/BaseballDetailContent', () => ({ default: () => 'baseball-detail' }));
vi.mock('./content/HockeyDetailContent', () => ({ default: () => 'hockey-detail' }));
vi.mock('./content/BasketballDetailContent', () => ({ default: () => 'basketball-detail' }));
vi.mock('./content/SoccerDetailContent', () => ({ default: () => 'soccer-detail' }));
vi.mock('../../hooks/useGameDetail', () => ({
  useGameDetail: vi.fn(game => ({ data: { summary: true }, displayGame: game, loading: false, error: null })),
}));

afterEach(() => vi.clearAllMocks());

const renderPane = league => render(
  <DetailPane game={{ id: 'g1', league, status: { type: 'STATUS_FINAL' } }} colorCoding onClose={() => {}} />
);

describe('DetailPane picks the detail view by league', () => {
  it.each([
    ['llws', 'baseball-detail'], ['mlb', 'baseball-detail'], ['wbc', 'baseball-detail'],
    ['nhl', 'hockey-detail'], ['uefa_euro', 'soccer-detail'],
  ])('shows the right detail for %s', (league, expected) => {
    renderPane(league);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it.each(['constructor', '__proto__', 'unknown'])('says there is no detail view for the league %j', (league) => {
    renderPane(league);
    expect(screen.getByText(/No detail view available/)).toBeInTheDocument();
  });

  it('does not offer a standings popup for a league without standings', () => {
    renderPane('llws');
    expect(screen.queryByRole('button', { name: /standings/i })).toBeNull();
  });
});
