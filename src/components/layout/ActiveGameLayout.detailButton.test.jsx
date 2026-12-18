import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ActiveGameLayout from './ActiveGameLayout';

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children }) => <div>{children}</div>,
  Droppable: ({ children }) => children({ droppableProps: {}, innerRef: vi.fn(), placeholder: null }),
}));

vi.mock('../game-tiles/GameTileFactory', () => ({
  default: ({ game, onToggleDetailMode }) => (
    <div data-testid="game-tile">
      {game.id}
      {onToggleDetailMode && <button aria-label={`Open ${game.id} details`} />}
    </div>
  ),
}));

vi.mock('../detail/DetailPane', () => ({
  default: ({ game }) => <div data-testid="detail-pane">{game.id}</div>,
}));

const game = (id, league) => ({
  id,
  league,
  homeTeam: { id: `${id}-home`, name: 'Home', record: null },
  awayTeam: { id: `${id}-away`, name: 'Away', record: null },
});

const renderGames = (games) => render(
  <ActiveGameLayout
    filteredGames={games}
    selectedDate="2026-08-29"
    todayDate="2026-08-29"
    onSelectedDateChange={vi.fn()}
    settings={{ selectedLeagues: [], refreshInterval: 30, colorCoding: true }}
    loading={false}
    error={null}
    updateFrequency="30s"
    liveGamesCount={0}
    onForceRefresh={vi.fn()}
    recordsOverlay={{}}
    pinnedIds={new Set()}
    activeDetailKeys={[]}
    togglePin={vi.fn()}
    isInDetailMode={vi.fn(() => false)}
    toggleDetailMode={vi.fn()}
    onRecordsUpdate={vi.fn()}
  />
);

describe('the detail button of a game tile', () => {
  it.each(['MLB', 'NHL', 'NBA', 'NFL', 'WBC', 'BUNDESLIGA1', 'UEFA_EURO'])('is offered for %s games', (league) => {
    renderGames([game('g1', league)]);
    expect(screen.getByLabelText('Open g1 details')).toBeInTheDocument();
  });

  it('is not offered for Little League World Series games, whatever the letter case', () => {
    renderGames([game('ll1', 'LLWS'), game('ll2', 'llws'), game('ll3', 'Llws')]);
    expect(screen.getAllByTestId('game-tile')).toHaveLength(3);
    expect(screen.queryByLabelText(/details/)).toBeNull();
  });

  it('is only withheld from the Little League games in a mixed day', () => {
    renderGames([game('mlb1', 'MLB'), game('ll1', 'LLWS'), game('wbc1', 'WBC')]);
    expect(screen.getByLabelText('Open mlb1 details')).toBeInTheDocument();
    expect(screen.getByLabelText('Open wbc1 details')).toBeInTheDocument();
    expect(screen.queryByLabelText('Open ll1 details')).toBeNull();
  });

  it('is still withheld for the OpenLigaDB leagues, as before', () => {
    renderGames([game('d1', 'DEL'), game('b1', 'BL3')]);
    expect(screen.queryByLabelText(/details/)).toBeNull();
  });

  it.each(['constructor', '__proto__', 'toString', 'unknown'])(
    'does not throw for the odd league key %j', (league) => {
      expect(() => renderGames([game('x1', league)])).not.toThrow();
    },
  );
});
