import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
  default: ({ game, onToggleDetailMode }) => (
    <div data-testid="game-tile">
      {game.id}
      {onToggleDetailMode && <button aria-label={`Open ${game.id} details`} />}
    </div>
  )
}));

vi.mock('../detail/DetailPane', () => ({
  default: ({ game }) => <div data-testid="detail-pane">{game.id}</div>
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
    showFavoriteTeamsOnly: false,
    favoriteTeams: [],
  },
  loading: false,
  error: null,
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

describe('ActiveGameLayout', () => {
  it('renders the loading state and refresh information', () => {
    render(<ActiveGameLayout {...makeProps({ loading: true })} />);

    expect(screen.getByText(/Loading games/)).toBeInTheDocument();
    expect(screen.getByText(/Smart updates: 30s/)).toBeInTheDocument();
  });

  it('shows an empty-state message when no games are available', () => {
    render(<ActiveGameLayout {...makeProps()} />);

    expect(screen.getByText('No games scheduled')).toBeInTheDocument();
    expect(screen.getByText('There are no games scheduled for the selected leagues on this date.')).toBeInTheDocument();
  });

  it('renders games not shown in the detail pane alongside a selected detail pane', () => {
    render(<ActiveGameLayout {...makeProps({
      filteredGames: [game('one'), game('two')],
      activeDetailKeys: ['NHL-one']
    })} />);

    expect(screen.getByTestId('detail-pane')).toHaveTextContent('one');
    expect(screen.getByTestId('game-tile')).toHaveTextContent('two');
  });

  it('shows only favorite-team games when favorite view is enabled', () => {
    const favoriteGame = {
      ...game('favorite'),
      homeTeam: { ...game('favorite').homeTeam, id: 'team-one' }
    };
    const otherGame = game('other');

    render(<ActiveGameLayout {...makeProps({
      filteredGames: [otherGame, favoriteGame],
      settings: {
        ...makeProps().settings,
        showFavoriteTeamsOnly: true,
        favoriteTeams: ['nhlteam-one']
      }
    })} />);

    expect(screen.getByTestId('game-tile')).toHaveTextContent('favorite');
    expect(screen.queryByText('other')).not.toBeInTheDocument();
  });

  it('shows a distinct empty state when favorite view has no selected teams', () => {
    render(<ActiveGameLayout {...makeProps({
      settings: { ...makeProps().settings, showFavoriteTeamsOnly: true }
    })} />);

    expect(screen.getByText('Choose favorite teams')).toBeInTheDocument();
    expect(screen.getByText('Add teams in Settings to see their games together here.')).toBeInTheDocument();
    expect(screen.queryByText('No games scheduled')).not.toBeInTheDocument();
  });

  it('shows a distinct empty state when selected favorites have no matching games', () => {
    render(<ActiveGameLayout {...makeProps({
      filteredGames: [game('other')],
      settings: {
        ...makeProps().settings,
        showFavoriteTeamsOnly: true,
        favoriteTeams: ['nhlteam-one']
      }
    })} />);

    expect(screen.getByText('No favorite-team games')).toBeInTheDocument();
    expect(screen.queryByTestId('game-tile')).not.toBeInTheDocument();
  });

  it.each(['BL3', 'DEL', 'DEL2'])(
    'disables the detail action for %s but keeps it for ESPN games',
    openLigaLeague => {
    render(<ActiveGameLayout {...makeProps({
      filteredGames: [game('openliga', openLigaLeague), game('espn', 'NHL')]
    })} />);

    expect(screen.queryByRole('button', { name: 'Open openliga details' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open espn details' })).toBeInTheDocument();
    }
  );

  it('shows OpenLigaDB games as they arrive while other provider requests are pending', () => {
    render(<ActiveGameLayout {...makeProps({
      filteredGames: [game('del-game', 'DEL')],
      settings: {
        ...makeProps().settings,
        selectedLeagues: ['del', 'del2']
      },
      loading: true
    })} />);

    expect(screen.getByText('Loading games...')).toBeInTheDocument();
    expect(screen.getByTestId('game-tile')).toHaveTextContent('del-game');
    expect(screen.queryByText(/OpenLigaDB data:/)).not.toBeInTheDocument();
  });

  it('preserves the existing loading behavior for ESPN-only selections', () => {
    render(<ActiveGameLayout {...makeProps({
      filteredGames: [game('nhl-game')],
      loading: true
    })} />);

    expect(screen.getByText('Loading games...')).toBeInTheDocument();
    expect(screen.queryByTestId('game-tile')).not.toBeInTheDocument();
  });
});
