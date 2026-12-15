/* @vitest-environment jsdom */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { fetchAllGames } from './services/sportsApi';
import { useIncrementalUpdates } from './hooks/useIncrementalUpdates';
import { AVAILABLE_LEAGUES, DEFAULT_SETTINGS, OPENLIGADB_LEAGUES } from './config/constants';

// --- Test doubles -------------------------------------------------------------------------
// Child components are replaced with stubs that record the props App gives them, so the
// tests can check what App passes down and drive App through the callbacks it provides.

const { captured, flags } = vi.hoisted(() => ({
  captured: {},
  flags: { layoutThrows: false },
}));

vi.mock('./components/layout/ActiveGameLayout', () => ({
  default: props => {
    captured.layout = props;
    if (flags.layoutThrows) throw new Error('layout exploded');
    return <div data-testid="layout" />;
  },
}));

vi.mock('./components/layout/DateNavigation', () => ({
  default: props => {
    captured.date = props;
    return <div data-testid="date-nav">{props.selectedDate}</div>;
  },
}));

vi.mock('./components/LeagueSelector', () => ({
  default: props => {
    captured.league = props;
    return <div data-testid="league-selector" />;
  },
}));

vi.mock('./components/Settings', () => ({
  default: props => {
    captured.settings = props;
    return <div data-testid="settings" data-open={String(props.isOpen)} />;
  },
}));

vi.mock('./components/InfoModal', () => ({
  default: props => {
    captured.info = props;
    return <div data-testid="info" data-open={String(props.isOpen)} />;
  },
}));

vi.mock('./components/IncrementalUpdatesMonitor', () => ({
  default: props => {
    captured.monitor = props;
    return <div data-testid="monitor" data-visible={String(props.isVisible)} />;
  },
}));

vi.mock('./components/Toast', () => ({
  default: props => (
    <div data-testid="toasts">
      {props.toasts.map(toast => <div key={toast.id}>{toast.message}</div>)}
    </div>
  ),
}));

vi.mock('./hooks/useIncrementalUpdates', () => ({
  useIncrementalUpdates: vi.fn(),
}));

vi.mock('./services/sportsApi', async importOriginal => ({
  ...(await importOriginal()),
  fetchAllGames: vi.fn(),
}));

// --- Helpers ------------------------------------------------------------------------------

const incrementalState = (overrides = {}) => ({
  games: {},
  loading: false,
  error: null,
  lastUpdated: null,
  forceRefresh: vi.fn(),
  updateStats: { requests: 1 },
  recentChanges: [],
  changeSummary: {},
  liveGamesCount: 0,
  updateFrequency: 'Every 30s',
  ...overrides,
});

const makeGame = (id = '1', league = 'nfl') => ({
  id,
  league,
  homeTeam: { id: `${id}-h`, name: `Home ${id}`, abbreviation: 'HOM' },
  awayTeam: { id: `${id}-a`, name: `Away ${id}`, abbreviation: 'AWY' },
  status: { type: 'STATUS_SCHEDULED', completed: false },
  date: new Date().toISOString(),
});

const todayInput = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

const lastIncrementalCall = () => vi.mocked(useIncrementalUpdates).mock.calls.at(-1);
const percent = container => container.querySelector('.min-zoom-display').textContent;
const expandHeader = container => fireEvent.click(container.querySelector('.header-menu-icon'));
const switchToTraditionalMode = container => {
  expandHeader(container);
  fireEvent.click(container.querySelector('.update-mode-button'));
};

describe('App', () => {
  beforeEach(() => {
    for (const key of Object.keys(captured)) delete captured[key];
    flags.layoutThrows = false;
    vi.mocked(useIncrementalUpdates).mockReset().mockReturnValue(incrementalState());
    vi.mocked(fetchAllGames).mockReset().mockResolvedValue({});
    vi.mocked(localStorage.getItem).mockReset();
    vi.mocked(localStorage.setItem).mockReset();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.removeProperty('--app-scale');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('header', () => {
    it('starts minimized with the clock, date navigation and zoom display', () => {
      const { container } = render(<App />);

      expect(container.querySelector('.header.expanded')).toBeNull();
      expect(container.querySelector('.live-clock')).not.toBeNull();
      expect(screen.getByTestId('date-nav')).toHaveTextContent(todayInput());
      expect(percent(container)).toBe('100%');
      expect(screen.queryByText('🏆 Live Sports Results')).not.toBeInTheDocument();
    });

    it('expands when the trophy is clicked and closes again with the close button', () => {
      const { container } = render(<App />);

      expandHeader(container);
      expect(screen.getByText('🏆 Live Sports Results')).toBeInTheDocument();
      expect(container.querySelector('.header.expanded')).not.toBeNull();

      fireEvent.click(screen.getByTitle('Close header'));
      expect(screen.queryByText('🏆 Live Sports Results')).not.toBeInTheDocument();
    });

    it('closes when the user clicks outside the header', () => {
      const { container } = render(<App />);
      expandHeader(container);

      fireEvent.mouseDown(document.body);
      expect(screen.queryByText('🏆 Live Sports Results')).not.toBeInTheDocument();
    });

    it('stays open when the user clicks inside the header', () => {
      const { container } = render(<App />);
      expandHeader(container);

      fireEvent.mouseDown(screen.getByText('🏆 Live Sports Results'));
      expect(screen.getByText('🏆 Live Sports Results')).toBeInTheDocument();
    });

    it('ticks the clock every second', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-06-01T10:00:00'));
      const { container } = render(<App />);
      const before = container.querySelector('.live-clock').textContent;

      act(() => { vi.advanceTimersByTime(5000); });
      expect(container.querySelector('.live-clock').textContent).not.toBe(before);
    });

    it('hides the last-updated line until data has loaded', () => {
      const { container } = render(<App />);
      expandHeader(container);

      expect(screen.queryByText(/Last updated:/)).not.toBeInTheDocument();
    });

    it('shows the incremental update frequency next to the last-updated time', () => {
      vi.mocked(useIncrementalUpdates).mockReturnValue(
        incrementalState({ lastUpdated: new Date(), updateFrequency: 'Every 12s' }),
      );
      const { container } = render(<App />);
      expandHeader(container);

      expect(screen.getByText(/Last updated:/)).toBeInTheDocument();
      expect(screen.getByText('(Every 12s)')).toBeInTheDocument();
    });
  });

  describe('data from incremental updates', () => {
    it('subscribes with the selected leagues, refresh interval, mode and date', () => {
      render(<App />);

      expect(lastIncrementalCall()).toEqual([
        DEFAULT_SETTINGS.selectedLeagues,
        DEFAULT_SETTINGS.refreshInterval,
        true,
        todayInput(),
      ]);
    });

    it('does not fetch directly while incremental mode is on', () => {
      render(<App />);
      expect(fetchAllGames).not.toHaveBeenCalled();
    });

    it('passes filtered games, loading and error state to the layout', () => {
      vi.mocked(useIncrementalUpdates).mockReturnValue(incrementalState({
        games: { nfl: [makeGame('1')], nhl: [makeGame('2', 'nhl')] },
        loading: true,
        error: 'upstream down',
        liveGamesCount: 3,
        updateFrequency: 'Every 9s',
      }));
      render(<App />);

      expect(captured.layout.filteredGames.map(game => game.id)).toEqual(['1', '2']);
      expect(captured.layout.loading).toBe(true);
      expect(captured.layout.error).toBe('upstream down');
      expect(captured.layout.useIncrementalMode).toBe(true);
      expect(captured.layout.liveGamesCount).toBe(3);
      expect(captured.layout.updateFrequency).toBe('Every 9s');
    });

    it('only shows games from the selected leagues', () => {
      vi.mocked(useIncrementalUpdates).mockReturnValue(incrementalState({
        games: { nfl: [makeGame('1')], cricket: [makeGame('9', 'cricket')] },
      }));
      render(<App />);

      expect(captured.layout.filteredGames.map(game => game.id)).toEqual(['1']);
    });

    it('offers the teams from loaded games to the settings dialog', () => {
      vi.mocked(useIncrementalUpdates).mockReturnValue(incrementalState({
        games: { nfl: [makeGame('1')] },
      }));
      render(<App />);

      expect(captured.settings.availableTeams).toEqual([
        { id: 'nfl1-a', name: 'Away 1', abbreviation: 'AWY', league: 'NFL' },
        { id: 'nfl1-h', name: 'Home 1', abbreviation: 'HOM', league: 'NFL' },
      ]);
    });

    it('forces a refresh through the incremental hook', () => {
      const forceRefresh = vi.fn();
      vi.mocked(useIncrementalUpdates).mockReturnValue(incrementalState({ forceRefresh }));
      render(<App />);

      act(() => captured.layout.onForceRefresh());
      expect(forceRefresh).toHaveBeenCalledTimes(1);
      expect(fetchAllGames).not.toHaveBeenCalled();
    });

    it('passes the monitor the incremental statistics', () => {
      vi.mocked(useIncrementalUpdates).mockReturnValue(incrementalState({
        updateStats: { requests: 7 },
        recentChanges: [{ id: 'c1' }],
        changeSummary: { total: 1 },
        liveGamesCount: 2,
      }));
      render(<App />);

      expect(captured.monitor).toMatchObject({
        updateStats: { requests: 7 },
        recentChanges: [{ id: 'c1' }],
        changeSummary: { total: 1 },
        liveGamesCount: 2,
      });
    });
  });

  describe('traditional update mode', () => {
    it('loads games directly once the mode is switched', async () => {
      const game = makeGame('1');
      vi.mocked(fetchAllGames).mockResolvedValue({ nfl: [game] });
      const { container } = render(<App />);

      switchToTraditionalMode(container);

      await waitFor(() => expect(captured.layout.filteredGames).toHaveLength(1));
      expect(fetchAllGames).toHaveBeenCalledWith(
        DEFAULT_SETTINGS.selectedLeagues,
        false,
        { signal: expect.any(AbortSignal), date: todayInput() },
      );
      expect(captured.layout.useIncrementalMode).toBe(false);
      expect(captured.layout.loading).toBe(false);
      expect(lastIncrementalCall()[2]).toBe(false);
    });

    it('updates the toggle button title and icon', () => {
      const { container } = render(<App />);
      expandHeader(container);
      const button = container.querySelector('.update-mode-button');

      expect(button).toHaveAttribute('title', 'Switch to Traditional Updates');
      expect(button).toHaveAttribute('data-mode', 'incremental');

      fireEvent.click(button);
      expect(button).toHaveAttribute('title', 'Switch to Incremental Updates');
      expect(button).toHaveAttribute('data-mode', 'traditional');
    });

    it('shows the refresh interval in the header', async () => {
      const { container } = render(<App />);
      switchToTraditionalMode(container);

      await waitFor(() => expect(screen.getByText(/Last updated:/)).toBeInTheDocument());
      expect(screen.getByText('(Updates every 30s)')).toBeInTheDocument();
    });

    it('reports the error message when loading fails', async () => {
      vi.mocked(fetchAllGames).mockRejectedValue(new Error('boom'));
      const { container } = render(<App />);
      switchToTraditionalMode(container);

      await waitFor(() => expect(captured.layout.error).toBe('boom'));
      expect(captured.layout.loading).toBe(false);
    });

    it('uses a generic message for non-Error failures', async () => {
      vi.mocked(fetchAllGames).mockRejectedValue('nope');
      const { container } = render(<App />);
      switchToTraditionalMode(container);

      await waitFor(() => expect(captured.layout.error).toBe('Failed to load games.'));
    });

    it('refreshes on demand', async () => {
      const { container } = render(<App />);
      switchToTraditionalMode(container);
      await waitFor(() => expect(fetchAllGames).toHaveBeenCalledTimes(1));

      act(() => captured.layout.onForceRefresh());
      await waitFor(() => expect(fetchAllGames).toHaveBeenCalledTimes(2));
      expect(lastIncrementalCall()[2]).toBe(false);
    });

    it('refreshes automatically on the configured interval', async () => {
      vi.useFakeTimers();
      const { container } = render(<App />);
      switchToTraditionalMode(container);
      await act(async () => {});
      expect(fetchAllGames).toHaveBeenCalledTimes(1);

      await act(async () => { vi.advanceTimersByTime(30_000); });
      expect(fetchAllGames).toHaveBeenCalledTimes(2);
      await act(async () => { vi.advanceTimersByTime(30_000); });
      expect(fetchAllGames).toHaveBeenCalledTimes(3);
    });

    it('stops polling when switching back to incremental mode', async () => {
      vi.useFakeTimers();
      const { container } = render(<App />);
      switchToTraditionalMode(container);
      await act(async () => {});

      fireEvent.click(container.querySelector('.update-mode-button'));
      await act(async () => { vi.advanceTimersByTime(120_000); });
      expect(fetchAllGames).toHaveBeenCalledTimes(1);
    });

    it('ignores an abandoned request when a newer one supersedes it', async () => {
      vi.mocked(fetchAllGames)
        .mockImplementationOnce((_leagues, _flag, { signal }) => new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted by newer request')));
        }))
        .mockResolvedValue({ nfl: [makeGame('2')] });
      const { container } = render(<App />);
      switchToTraditionalMode(container);
      await waitFor(() => expect(fetchAllGames).toHaveBeenCalledTimes(1));

      // Changing the date starts a new request and aborts the first one.
      act(() => captured.date.onSelectedDateChange('2020-01-01'));

      await waitFor(() => expect(fetchAllGames).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(captured.layout.loading).toBe(false));
      expect(captured.layout.error).toBeNull();
    });
  });

  describe('date selection', () => {
    it('passes a newly selected date to the data hook', () => {
      render(<App />);

      act(() => captured.date.onSelectedDateChange('2020-01-01'));

      expect(screen.getByTestId('date-nav')).toHaveTextContent('2020-01-01');
      expect(lastIncrementalCall()[3]).toBe('2020-01-01');
    });

    it('snaps back to today when a phone-sized window is resized', () => {
      const original = window.innerWidth;
      try {
        render(<App />);
        act(() => captured.date.onSelectedDateChange('2020-01-01'));

        window.innerWidth = 400;
        act(() => { window.dispatchEvent(new Event('resize')); });

        expect(screen.getByTestId('date-nav')).toHaveTextContent(todayInput());
      } finally {
        window.innerWidth = original;
      }
    });

    it('keeps the chosen date when a wide window is resized', () => {
      const original = window.innerWidth;
      try {
        window.innerWidth = 1200;
        render(<App />);
        act(() => captured.date.onSelectedDateChange('2020-01-01'));

        act(() => { window.dispatchEvent(new Event('resize')); });
        expect(screen.getByTestId('date-nav')).toHaveTextContent('2020-01-01');
      } finally {
        window.innerWidth = original;
      }
    });
  });

  describe('settings', () => {
    it('starts with the default settings', () => {
      render(<App />);
      expect(captured.layout.settings).toMatchObject({
        selectedLeagues: DEFAULT_SETTINGS.selectedLeagues,
        refreshInterval: DEFAULT_SETTINGS.refreshInterval,
        showYesterdayResults: true,
      });
    });

    it('opens and closes the settings dialog', () => {
      const { container } = render(<App />);
      expect(screen.getByTestId('settings')).toHaveAttribute('data-open', 'false');

      expandHeader(container);
      fireEvent.click(screen.getByTitle('Settings'));
      expect(screen.getByTestId('settings')).toHaveAttribute('data-open', 'true');

      act(() => captured.settings.onClose());
      expect(screen.getByTestId('settings')).toHaveAttribute('data-open', 'false');
    });

    it('saves changes, applies the theme and shows a toast', () => {
      render(<App />);

      act(() => captured.settings.onSettingsChange({ ...DEFAULT_SETTINGS, darkMode: true }));

      expect(captured.settings.settings.darkMode).toBe(true);
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(localStorage.setItem).toHaveBeenCalledWith(
        'sportsAppSettings',
        expect.stringContaining('"darkMode":true'),
      );
      expect(screen.getByText('Settings saved')).toBeInTheDocument();
    });

    it('clears saved settings back to the defaults and shows a toast', () => {
      render(<App />);
      act(() => captured.settings.onSettingsChange({ ...DEFAULT_SETTINGS, darkMode: true }));

      act(() => captured.settings.onClearStorage());

      expect(captured.settings.settings.darkMode).toBe(false);
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
      expect(localStorage.removeItem).toHaveBeenCalledWith('sportsAppSettings');
      expect(screen.getByText('Cleared saved settings')).toBeInTheDocument();
    });

    it('toggles yesterday results from the header switch', () => {
      render(<App />);
      const toggle = screen.getByRole('checkbox');

      expect(toggle).toBeChecked();
      expect(screen.getByTitle("Hide yesterday's results")).toBeInTheDocument();

      fireEvent.click(toggle);
      expect(toggle).not.toBeChecked();
      expect(captured.layout.settings.showYesterdayResults).toBe(false);
      expect(screen.getByTitle("Show yesterday's results")).toBeInTheDocument();
    });
  });

  describe('league selection', () => {
    it('toggles a single league', () => {
      const { container } = render(<App />);
      expandHeader(container);

      act(() => captured.league.onLeagueToggle('nfl'));
      expect(captured.league.selectedLeagues).not.toContain('nfl');

      act(() => captured.league.onLeagueToggle('nfl'));
      expect(captured.league.selectedLeagues).toContain('nfl');
    });

    it('replaces the whole selection', () => {
      const { container } = render(<App />);
      expandHeader(container);

      act(() => captured.league.onSelectLeagues(['nhl', 'nba']));

      expect(captured.league.selectedLeagues).toEqual(['nhl', 'nba']);
      expect(lastIncrementalCall()[0]).toEqual(['nhl', 'nba']);
    });

    it('updates a ranked-only filter', () => {
      const { container } = render(<App />);
      expandHeader(container);

      act(() => captured.league.onRankedOnlyFilterChange('ncaam', true));

      expect(captured.league.rankedOnlyFilters).toEqual({
        ...DEFAULT_SETTINGS.rankedOnlyFilters,
        ncaam: true,
      });
    });

    it('hides the OpenLigaDB leagues until the user opts in', () => {
      const { container } = render(<App />);
      expandHeader(container);

      for (const league of OPENLIGADB_LEAGUES) {
        expect(captured.league.availableLeagues).not.toContain(league);
      }
      expect(captured.league.availableLeagues.length).toBeGreaterThan(0);

      try {
        act(() => captured.settings.onOpenLigaDbEnabledChange(true));
        expect(captured.settings.openLigaDbEnabled).toBe(true);
        expect(captured.league.availableLeagues).toEqual(AVAILABLE_LEAGUES);
      } finally {
        act(() => captured.settings.onOpenLigaDbEnabledChange(false));
      }
      expect(captured.settings.openLigaDbEnabled).toBe(false);
    });
  });

  describe('modals and panels', () => {
    it('opens the info dialog from the expanded header', () => {
      const { container } = render(<App />);
      expandHeader(container);

      fireEvent.click(container.querySelector('.info-button'));
      expect(screen.getByTestId('info')).toHaveAttribute('data-open', 'true');

      act(() => captured.info.onClose());
      expect(screen.getByTestId('info')).toHaveAttribute('data-open', 'false');
    });

    it('opens the info dialog from the minimized header', () => {
      const { container } = render(<App />);

      fireEvent.click(container.querySelector('.min-info-btn'));
      expect(screen.getByTestId('info')).toHaveAttribute('data-open', 'true');
    });

    it('opens and closes the incremental updates monitor', () => {
      const { container } = render(<App />);
      expect(screen.getByTestId('monitor')).toHaveAttribute('data-visible', 'false');

      expandHeader(container);
      fireEvent.click(container.querySelector('.monitor-button'));
      expect(screen.getByTestId('monitor')).toHaveAttribute('data-visible', 'true');

      act(() => captured.monitor.onClose());
      expect(screen.getByTestId('monitor')).toHaveAttribute('data-visible', 'false');
    });
  });

  describe('game state shared with the layout', () => {
    it('pins and unpins games', () => {
      render(<App />);
      expect(captured.layout.pinnedIds.size).toBe(0);

      act(() => captured.layout.togglePin('nfl-1'));
      expect(captured.layout.pinnedIds.has('nfl-1')).toBe(true);

      act(() => captured.layout.togglePin('nfl-1'));
      expect(captured.layout.pinnedIds.has('nfl-1')).toBe(false);
    });

    it('sorts a pinned game ahead of the others', () => {
      vi.mocked(useIncrementalUpdates).mockReturnValue(incrementalState({
        games: { nfl: [makeGame('1'), makeGame('2')] },
      }));
      render(<App />);
      expect(captured.layout.filteredGames.map(game => game.id)).toEqual(['1', '2']);

      act(() => captured.layout.togglePin('nfl-2'));
      expect(captured.layout.filteredGames.map(game => game.id)).toEqual(['2', '1']);
    });

    it('tracks games opened in detail mode', () => {
      render(<App />);
      expect(captured.layout.activeDetailKeys).toEqual([]);

      act(() => captured.layout.toggleDetailMode('nfl-1'));
      expect(captured.layout.activeDetailKeys).toEqual(['nfl-1']);
      expect(captured.layout.isInDetailMode('nfl-1')).toBe(true);
      expect(captured.layout.isInDetailMode('nfl-2')).toBe(false);

      act(() => captured.layout.toggleDetailMode('nfl-1'));
      expect(captured.layout.activeDetailKeys).toEqual([]);
    });

    it('keeps records fetched by the detail pane for the main tiles', () => {
      render(<App />);
      expect(captured.layout.recordsOverlay).toEqual({});

      act(() => captured.layout.onRecordsUpdate('nfl-1', '8-2', '3-7'));
      act(() => captured.layout.onRecordsUpdate('nhl-4', '20-5', '10-15'));

      expect(captured.layout.recordsOverlay).toEqual({
        'nfl-1': { homeRecord: '8-2', awayRecord: '3-7' },
        'nhl-4': { homeRecord: '20-5', awayRecord: '10-15' },
      });
    });
  });

  describe('zoom', () => {
    it('zooms in and out in 5% steps from the header buttons', () => {
      const { container } = render(<App />);

      fireEvent.click(screen.getAllByTitle('Zoom in')[0]);
      expect(percent(container)).toBe('105%');
      fireEvent.click(screen.getAllByTitle('Zoom out')[0]);
      fireEvent.click(screen.getAllByTitle('Zoom out')[0]);
      expect(percent(container)).toBe('95%');
    });

    it('resets the zoom from the expanded header', () => {
      const { container } = render(<App />);
      fireEvent.click(screen.getAllByTitle('Zoom in')[0]);
      expandHeader(container);

      fireEvent.click(screen.getByTitle('Reset zoom'));
      expect(screen.getByTitle('Zoom: 100%')).toBeInTheDocument();
    });

    it('applies and persists the zoom level', () => {
      render(<App />);
      fireEvent.click(screen.getAllByTitle('Zoom in')[0]);

      expect(document.documentElement.style.getPropertyValue('--app-scale')).toBe('1.05');
      expect(localStorage.setItem).toHaveBeenCalledWith('sportsAppZoom', '1.05');
    });

    it('restores the saved zoom level', () => {
      vi.mocked(localStorage.getItem).mockImplementation(key => (key === 'sportsAppZoom' ? '1.5' : null));
      const { container } = render(<App />);

      expect(percent(container)).toBe('150%');
    });

    it('falls back to 100% when storage is unavailable', () => {
      vi.mocked(localStorage.getItem).mockImplementation(() => { throw new Error('denied'); });
      const { container } = render(<App />);

      expect(percent(container)).toBe('100%');
    });

    it('stays within 50% and 200%', () => {
      vi.mocked(localStorage.getItem).mockImplementation(key => (key === 'sportsAppZoom' ? '2' : null));
      const { container, unmount } = render(<App />);
      fireEvent.click(screen.getAllByTitle('Zoom in')[0]);
      expect(percent(container)).toBe('200%');
      unmount();

      vi.mocked(localStorage.getItem).mockImplementation(key => (key === 'sportsAppZoom' ? '0.5' : null));
      const second = render(<App />);
      fireEvent.click(screen.getAllByTitle('Zoom out')[0]);
      expect(percent(second.container)).toBe('50%');
    });

    it('responds to keyboard shortcuts with Ctrl or Cmd', () => {
      const { container } = render(<App />);

      fireEvent.keyDown(window, { key: '+', ctrlKey: true });
      expect(percent(container)).toBe('105%');
      fireEvent.keyDown(window, { key: '=', metaKey: true });
      expect(percent(container)).toBe('110%');
      fireEvent.keyDown(window, { key: '-', ctrlKey: true });
      expect(percent(container)).toBe('105%');
      fireEvent.keyDown(window, { key: '0', ctrlKey: true });
      expect(percent(container)).toBe('100%');
    });

    it('ignores the same keys without a modifier', () => {
      const { container } = render(<App />);

      fireEvent.keyDown(window, { key: '+' });
      fireEvent.keyDown(window, { key: '0' });
      expect(percent(container)).toBe('100%');
    });

    it('ignores unrelated shortcuts', () => {
      const { container } = render(<App />);

      fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
      expect(percent(container)).toBe('100%');
    });

    it('zooms with Ctrl+wheel and ignores a plain wheel', () => {
      const { container } = render(<App />);

      fireEvent.wheel(window, { deltaY: -100 });
      expect(percent(container)).toBe('100%');

      fireEvent.wheel(window, { deltaY: -100, ctrlKey: true });
      expect(percent(container)).toBe('105%');
      fireEvent.wheel(window, { deltaY: 100, ctrlKey: true });
      expect(percent(container)).toBe('100%');
    });

    it('stops listening for shortcuts after unmount', () => {
      const { unmount } = render(<App />);
      const remove = vi.spyOn(window, 'removeEventListener');

      unmount();
      expect(remove).toHaveBeenCalledWith('keydown', expect.any(Function));
      expect(remove).toHaveBeenCalledWith('wheel', expect.any(Function));
    });

    it('zooms with a two-finger pinch', () => {
      const { container } = render(<App />);
      const app = container.querySelector('.App');
      const fingers = distance => [
        { clientX: 0, clientY: 0 },
        { clientX: distance, clientY: 0 },
      ];

      fireEvent.touchStart(app, { touches: fingers(100) });
      fireEvent.touchMove(app, { touches: fingers(150) });
      expect(percent(container)).toBe('150%');

      fireEvent.touchMove(app, { touches: fingers(300) });
      expect(percent(container)).toBe('200%');

      fireEvent.touchEnd(app);
      fireEvent.touchMove(app, { touches: fingers(50) });
      expect(percent(container)).toBe('200%');
    });

    it('ignores single-finger touches', () => {
      const { container } = render(<App />);
      const app = container.querySelector('.App');

      fireEvent.touchStart(app, { touches: [{ clientX: 0, clientY: 0 }] });
      fireEvent.touchMove(app, { touches: [{ clientX: 50, clientY: 0 }] });
      expect(percent(container)).toBe('100%');
    });
  });

  describe('error handling', () => {
    it('shows the error screen and logs when a child component crashes', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      flags.layoutThrows = true;
      // jsdom reports the thrown render error as an uncaught window error; keep the output clean.
      const swallow = event => event.preventDefault();
      window.addEventListener('error', swallow);

      try {
        render(<App />);
      } finally {
        window.removeEventListener('error', swallow);
      }

      expect(screen.getByText('layout exploded')).toBeInTheDocument();
      expect(screen.getByText('Try Again')).toBeInTheDocument();
      expect(consoleError).toHaveBeenCalledWith(
        'App-level error:',
        expect.objectContaining({ message: 'layout exploded' }),
        expect.anything(),
      );
    });
  });
});
