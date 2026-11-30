import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ActiveGameLayout from './ActiveGameLayout';

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children }) => <div>{children}</div>,
  Droppable: ({ children }) => children({
    droppableProps: {},
    innerRef: vi.fn(),
    placeholder: null
  })
}));

vi.mock('../game-tiles/GameTileFactory', () => ({
  default: ({ game, isFavorite }) => (
    <div data-testid="game-tile" data-favorite={String(isFavorite)}>{game.id}</div>
  )
}));

vi.mock('../detail/DetailPane', () => ({
  default: ({ game, isFavorite }) => (
    <div data-testid="detail-pane" data-favorite={String(isFavorite)}>{game.id}</div>
  )
}));

const game = (id, league = 'NHL') => ({
  id,
  league,
  homeTeam: { id: `${id}-home`, name: 'Home', record: null },
  awayTeam: { id: `${id}-away`, name: 'Away', record: null }
});

const makeProps = (overrides = {}) => ({
  filteredGames: [],
  selectedDate: '2026-11-29',
  todayDate: '2026-11-29',
  onSelectedDateChange: vi.fn(),
  settings: {
    selectedLeagues: ['NHL'],
    refreshInterval: 30,
    colorCoding: true,
    showTeamForm: true,
    favoriteTeams: []
  },
  loading: false,
  error: null,
  useIncrementalMode: true,
  updateFrequency: '30s',
  liveGamesCount: 0,
  onForceRefresh: vi.fn(),
  recordsOverlay: {},
  pinnedIds: new Set(),
  activeDetailKeys: [],
  togglePin: vi.fn(),
  isInDetailMode: vi.fn(() => false),
  toggleDetailMode: vi.fn(),
  onRecordsUpdate: vi.fn(),
  ...overrides
});

describe('ActiveGameLayout favorites', () => {
  it('flags only the tiles where a favorite team plays, on any date', () => {
    const props = makeProps({
      filteredGames: [game('g1'), game('g2')],
      settings: { ...makeProps().settings, favoriteTeams: ['nhlg1-away'] }
    });
    render(<ActiveGameLayout {...props} />);

    const tiles = screen.getAllByTestId('game-tile');
    expect(tiles.find(tile => tile.textContent === 'g1')).toHaveAttribute('data-favorite', 'true');
    expect(tiles.find(tile => tile.textContent === 'g2')).toHaveAttribute('data-favorite', 'false');
  });

  it('flags the game in the detail pane as well', () => {
    const props = makeProps({
      filteredGames: [game('g1')],
      activeDetailKeys: ['NHL-g1'],
      isInDetailMode: vi.fn(() => true),
      settings: { ...makeProps().settings, favoriteTeams: ['nhlg1-home'] }
    });
    render(<ActiveGameLayout {...props} />);

    expect(screen.getByTestId('detail-pane')).toHaveAttribute('data-favorite', 'true');
  });

  it('does not break when settings predate favorites', () => {
    const { favoriteTeams, ...legacySettings } = makeProps().settings;
    render(<ActiveGameLayout {...makeProps({ filteredGames: [game('g1')], settings: legacySettings })} />);
    expect(screen.getByTestId('game-tile')).toHaveAttribute('data-favorite', 'false');
  });
});
