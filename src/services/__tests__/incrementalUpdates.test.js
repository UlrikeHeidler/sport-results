import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { incrementalUpdatesManager } from '../incrementalUpdates';
import * as api from '../sportsApi';

describe('IncrementalUpdatesManager', () => {
  beforeEach(() => {
    // Provide a simple in-memory mock for localStorage (vitest/node env)
    Object.defineProperty(global, 'localStorage', {
      value: (function () {
        let store = Object.create(null);
        return {
          getItem(key) { return store[key] ?? null; },
          setItem(key, value) { store[key] = String(value); },
          removeItem(key) { delete store[key]; },
          clear() { store = Object.create(null); },
        };
      })(),
      writable: true,
    });

    // clear cache and listeners
    incrementalUpdatesManager.clearCache();
    if (incrementalUpdatesManager.changeListeners) {
      incrementalUpdatesManager.changeListeners.clear();
    }
    // reset lastFetch
    incrementalUpdatesManager.lastFetch = new Map();
    incrementalUpdatesManager.selectedDate = null;
    incrementalUpdatesManager.requestHistory = [];
    incrementalUpdatesManager.setDebugCaptureEnabled(false);
    incrementalUpdatesManager.clearDebugLogs();
    incrementalUpdatesManager.debugListeners.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should notify listeners when a game is updated and provide cloned game objects', async () => {
    // Prepare old and new game fixtures
    const oldGame = {
      id: 'game-1',
      league: 'MLB',
      homeTeam: { id: 'h1', name: 'Home', score: 1 },
      awayTeam: { id: 'a1', name: 'Away', score: 0 },
      status: { type: 'STATUS_IN_PROGRESS', displayClock: '5:00', period: 5 },
      date: new Date().toISOString(),
    };

    const newGame = {
      ...oldGame,
      homeTeam: { ...oldGame.homeTeam, score: 2 },
    };

    // Seed cache with the old game (simulate previously cached data)
    incrementalUpdatesManager.cache.set('games_mlb', [incrementalUpdatesManager.cloneGame(oldGame)]);

    // Mock fetchGames to return the updated game
    const fetchMock = vi.spyOn(api, 'fetchGames').mockResolvedValue([newGame]);

    const changesReceived = [];
    const unsubscribe = incrementalUpdatesManager.addChangeListener((changes) => {
      changesReceived.push(...changes);
    });

    // Run update
    const result = await incrementalUpdatesManager.fetchAndUpdateLeague('mlb');

    // Assertions
    expect(fetchMock).toHaveBeenCalled();
    expect(result).toBeDefined();
    expect(result.league).toBe('mlb');
    // Cache should be updated
    const cached = incrementalUpdatesManager.cache.get('games_mlb') || [];
    expect(cached.length).toBe(1);
    expect(cached[0].homeTeam.score).toBe(2);

    // Listener should have been notified of one GAME_UPDATED
    expect(changesReceived.length).toBeGreaterThan(0);
    const updateChange = changesReceived.find(c => c.type === 'GAME_UPDATED');
    expect(updateChange).toBeDefined();
    expect(updateChange.game.id).toBe('game-1');
    expect(updateChange.game.homeTeam.score).toBe(2);

    // Ensure the change payload game is not the exact same reference as the cached game (defensive clones)
    expect(updateChange.game).not.toBe(cached[0]);
    expect(incrementalUpdatesManager.getRequestHistory()).toEqual([
      expect.objectContaining({
        league: 'mlb',
        status: 'success',
        gameCount: 1,
        durationMs: expect.any(Number),
      }),
    ]);

    unsubscribe();
  });

  it('starts a new request instead of reusing an aborted in-flight request', async () => {
    let fetchCallCount = 0;
    const fetchMock = vi.spyOn(api, 'fetchGames').mockImplementation((_league, _date, { signal }) => {
      fetchCallCount += 1;
      if (fetchCallCount <= 2) {
        return new Promise((resolve, reject) => {
          signal.addEventListener(
            'abort',
            () => reject(new DOMException('The request was aborted.', 'AbortError')),
            { once: true }
          );
        });
      }
      return Promise.resolve([]);
    });

    const abortedRequest = incrementalUpdatesManager.fetchAndUpdateLeague('mlb');
    incrementalUpdatesManager.setTrackedLeagues([]);
    incrementalUpdatesManager.setTrackedLeagues(['mlb']);
    const retriedRequest = incrementalUpdatesManager.fetchAndUpdateLeague('mlb');

    await expect(abortedRequest).rejects.toMatchObject({ name: 'AbortError' });
    await expect(retriedRequest).resolves.toMatchObject({ league: 'mlb', games: [] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('captures concise refresh lifecycle events only when debug capture is enabled', async () => {
    const fetchMock = vi.spyOn(api, 'fetchGames').mockResolvedValue([]);
    const notifications = [];
    const unsubscribe = incrementalUpdatesManager.addDebugListener(state => notifications.push(state));

    await incrementalUpdatesManager.getGamesIncremental(['mlb'], true);
    expect(incrementalUpdatesManager.getDebugState().logs).toEqual([]);

    incrementalUpdatesManager.setDebugCaptureEnabled(true);
    await incrementalUpdatesManager.getGamesIncremental(['mlb'], true);

    const { logs } = incrementalUpdatesManager.getDebugState();
    expect(logs.map(log => log.message)).toEqual(expect.arrayContaining([
      'Debug capture enabled',
      'Refresh started',
      'League refresh started',
      'League refresh completed',
      'Refresh completed',
    ]));
    expect(logs.find(log => log.message === 'League refresh completed').data).toEqual(
      expect.objectContaining({ league: 'mlb', games: 0, changes: 0 })
    );
    expect(fetchMock).toHaveBeenCalled();
    expect(notifications.length).toBeGreaterThan(0);

    unsubscribe();
  });

  it('does not store raw error messages and keeps debug history bounded', async () => {
    incrementalUpdatesManager.setDebugCaptureEnabled(true);
    vi.spyOn(api, 'fetchGames').mockRejectedValue(new Error('raw provider response contents'));

    await expect(incrementalUpdatesManager.getGamesIncremental(['mlb'], true)).rejects.toThrow();
    const failure = incrementalUpdatesManager.getDebugState().logs.find(
      log => log.message === 'League refresh failed'
    );
    expect(failure).toBeDefined();
    expect(JSON.stringify(failure)).not.toContain('raw provider response contents');

    for (let index = 0; index < 105; index += 1) {
      incrementalUpdatesManager.addDebugLog(`event ${index}`);
    }
    expect(incrementalUpdatesManager.getDebugState().logs).toHaveLength(100);
    expect(incrementalUpdatesManager.getDebugState().logs[0].message).toBe('event 104');
  });

  it('fetches the selected date without adding previous-date games outside Today', async () => {
    const fetchMock = vi.spyOn(api, 'fetchGames').mockResolvedValue([]);
    const selectedDate = api.shiftDateInputValue(api.getDateInputValue(), -2);

    await expect(
      incrementalUpdatesManager.getGamesIncremental(['mlb'], true, selectedDate)
    ).resolves.toEqual({ mlb: [] });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'mlb',
      selectedDate.replaceAll('-', ''),
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('keeps previous-date live games in Today while excluding previous scheduled games', async () => {
    const todayDate = api.getDateInputValue();
    const todayFilter = api.getDateFilter(todayDate);
    const previousFilter = api.getPreviousDateFilter(todayFilter);
    const game = (id, statusType, date) => ({
      id,
      league: 'MLB',
      homeTeam: { id: `home-${id}`, name: 'Home', score: 0 },
      awayTeam: { id: `away-${id}`, name: 'Away', score: 0 },
      status: { type: statusType, completed: statusType === 'STATUS_FINAL' },
      date
    });
    const todayGame = game('today', 'STATUS_SCHEDULED', new Date());
    const liveCarryover = game('live-carryover', 'STATUS_IN_PROGRESS', new Date(Date.now() - 60_000));
    const scheduledCarryover = game('scheduled-carryover', 'STATUS_SCHEDULED', new Date(Date.now() - 60_000));
    const fetchMock = vi.spyOn(api, 'fetchGames').mockImplementation((_league, date) =>
      Promise.resolve(date === previousFilter ? [liveCarryover, scheduledCarryover] : [todayGame])
    );

    const result = await incrementalUpdatesManager.getGamesIncremental(
      ['mlb'],
      true,
      todayDate
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.mlb.map(item => item.id)).toEqual(['today', 'live-carryover']);
  });

  it('should notify listeners when only situation changes', async () => {
    const baseGame = {
      id: 'game-2',
      league: 'mlb',
      homeTeam: { id: 'h2', name: 'Home2', score: 1 },
      awayTeam: { id: 'a2', name: 'Away2', score: 0 },
      status: { type: 'STATUS_IN_PROGRESS', displayClock: '6:00', period: 3 },
      date: new Date().toISOString(),
      situation: { balls: 1, strikes: 0, outs: 0 },
    };

    const updatedGame = {
      ...baseGame,
      situation: { balls: 3, strikes: 2, outs: 1 },
    };

    // Seed cache with the base game
    incrementalUpdatesManager.cache.set('games_mlb', [incrementalUpdatesManager.cloneGame(baseGame)]);

    const fetchMock = vi.spyOn(api, 'fetchGames').mockResolvedValue([updatedGame]);

    const changes = [];
    const unsub = incrementalUpdatesManager.addChangeListener((c) => changes.push(...c));

    await incrementalUpdatesManager.fetchAndUpdateLeague('mlb');

    expect(fetchMock).toHaveBeenCalled();
    expect(changes.length).toBeGreaterThan(0);
    const sitChange = changes.find(ch => ch.field === 'situation' || (ch.type === 'GAME_UPDATED' && ch.changes && ch.changes.some(x => x.field === 'situation')));
    // Either the top-level change will have field set or the nested changes include situation
    expect(sitChange).toBeDefined();

    unsub();
  });

  it('propagates failed league requests instead of returning missing league data', async () => {
    vi.spyOn(api, 'fetchGames').mockRejectedValue(new Error('Scoreboard unavailable'));

    await expect(
      incrementalUpdatesManager.getGamesIncremental(['mlb'], true)
    ).rejects.toThrow('Scoreboard unavailable');
    expect(incrementalUpdatesManager.cache.has('games_mlb')).toBe(false);
    expect(incrementalUpdatesManager.getRequestHistory()).toEqual([
      expect.objectContaining({
        league: 'mlb',
        status: 'failed',
        gameCount: null,
        durationMs: expect.any(Number),
      }),
    ]);
  });

  it('aborts in-flight requests when a league is no longer tracked', async () => {
    const fetchMock = vi.spyOn(api, 'fetchGames').mockImplementation((_league, _date, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      })
    );
    const request = incrementalUpdatesManager.fetchAndUpdateLeague('mlb');

    incrementalUpdatesManager.setTrackedLeagues([]);

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([, , { signal }]) => signal.aborted)).toBe(true);
    expect(incrementalUpdatesManager.getRequestHistory()).toEqual([
      expect.objectContaining({
        league: 'mlb',
        status: 'cancelled',
        gameCount: null,
        durationMs: expect.any(Number),
      }),
    ]);
  });
});
