import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetailPane from './DetailPane';

vi.mock('../game-tiles/GameTileFactory', () => ({ default: () => null }));
vi.mock('./content/FootballDetailContent', () => ({ default: () => null }));
vi.mock('./content/BaseballDetailContent', () => ({ default: () => null }));
vi.mock('./content/HockeyDetailContent', () => ({ default: () => null }));
vi.mock('./content/BasketballDetailContent', () => ({ default: () => null }));
vi.mock('./content/SoccerDetailContent', () => ({ default: () => null }));
vi.mock('../../hooks/useGameDetail', () => ({
  useGameDetail: vi.fn((game) => ({ data: null, displayGame: game, loading: false, error: null })),
}));
vi.mock('../shared/EspnStandingsPopup', () => ({
  default: ({ game, onClose }) => (
    <div role="dialog" data-league={game.league}>
      <button onClick={onClose}>close popup</button>
    </div>
  ),
}));

const renderPane = (game) => render(
  <DetailPane game={{ id: 'g1', status: { type: 'STATUS_SCHEDULED' }, ...game }} colorCoding onClose={() => {}} />
);

afterEach(() => vi.clearAllMocks());

describe('detail pane league pill standings', () => {
  it('opens and closes the standings popup from the league pill', () => {
    renderPane({ league: 'nhl' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View NHL standings' }));
    expect(screen.getByRole('dialog')).toHaveAttribute('data-league', 'nhl');
    fireEvent.click(screen.getByText('close popup'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the pill a plain label for leagues without standings', () => {
    const { container } = renderPane({ league: 'wbc' });
    expect(container.querySelector('.detail-pane-league').tagName).toBe('SPAN');
    expect(screen.queryByRole('button', { name: /standings/i })).toBeNull();
  });

  it('never makes the pill interactive for hostile league keys', () => {
    for (const league of ['__proto__', 'constructor', 'toString', '<img src=x onerror=alert(1)>']) {
      const { container, unmount } = renderPane({ league });
      expect(container.querySelector('.detail-pane-league').tagName).toBe('SPAN');
      expect(screen.queryByRole('dialog')).toBeNull();
      unmount();
    }
  });
});
