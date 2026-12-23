// Incremental Updates Service for Sports Results App
// Provides efficient data synchronization with minimal API calls and optimal user experience

import { fetchGames, getDateFilter, getDateString, getPreviousDateFilter } from './sportsApi';
import { isGameOngoing, isGameFinal } from './gameUtils';
import { ApiError, isAbortError } from '../utils/errors';

const DEBUG_LOG_LIMIT = 100;

/**
 * Incremental Updates Manager
 * Handles smart data fetching, caching, and change detection
 */
/**
 * What the Update Health tab shows for a failed refresh: the message, the endpoint that failed,
 * the HTTP status when there was one, and the browser's own reason (e.g. "Failed to fetch").
 */
export const describeFailure = (error) => ({
  message: error instanceof Error ? error.message : String(error),
  endpoint: error?.endpoint ?? error?.context?.endpoint ?? null,
  status: error?.status ?? error?.context?.status ?? null,
  reason: error?.context?.originalError ?? null,
});

const PREVIOUS_DAY_CACHE_TTL_MS = 10 * 60_000;

class IncrementalUpdatesManager {
  constructor() {
    this.cache = new Map(); // Game data cache
    this.lastFetch = new Map(); // Last fetch timestamps per league
    this.changeListeners = new Set(); // Change event listeners
    this.debugListeners = new Set();
    this.debugLogs = [];
    this.debugCaptureEnabled = false;
    this.updateQueue = new Map(); // Queued updates
    this.inFlightRequests = new Map();
    this.failedLeagues = [];
    // Yesterday's scoreboard per league, kept while every game on it is final (see getPreviousDayGames).
    this.previousDayCache = new Map();
    this.requestHistory = [];
    this.isUpdating = false;
    this.updateInterval = null;
    this.isEnabled = false;
    this.selectedDate = null;
    this.visibilityListenerAttached = false;
    this.handleVisibilityChange = () => {
      if (!this.isEnabled) return;
      if (document.hidden) this.pauseUpdates();
      else this.resumeUpdates();
    };
    this.userRefreshInterval = 30; // Default to 30s if not set
    // Configuration
    this.config = {
      minUpdateInterval: 5000, // Minimum 5 seconds between updates
      maxUpdateInterval: 60000, // Maximum 60 seconds for live games
      cacheExpiry: 300000, // 5 minutes cache expiry
      batchUpdateDelay: 1000, // 1 second delay for batching updates
      retryAttempts: 3,
      retryDelay: 2000
    };
  }

  // Deep clone a game object, including all nested objects/arrays, to ensure React state updates
  cloneGame(game) {
    if (!game) return game;
    try {
      // Deep clone using structuredClone if available (modern browsers)
      if (typeof structuredClone === 'function') {
        return structuredClone(game);
      }
      // Fallback: manual deep clone for all relevant fields
      return {
        ...game,
        homeTeam: game.homeTeam ? { ...game.homeTeam } : null,
        awayTeam: game.awayTeam ? { ...game.awayTeam } : null,
        teams: game.teams ? {
          home: game.teams.home ? { ...game.teams.home } : null,
          away: game.teams.away ? { ...game.teams.away } : null
        } : null,
        status: game.status ? { ...game.status } : null,
        situation: game.situation
          ? (Array.isArray(game.situation)
              ? game.situation.map(s => (typeof s === 'object' && s !== null ? { ...s } : s))
              : { ...game.situation })
          : null,
        date: game.date ? new Date(game.date) : null,
        finishedAt: game.finishedAt ? new Date(game.finishedAt) : null
      };
    } catch (e) {
      // Fallback to returning the original object if cloning fails
      return JSON.parse(JSON.stringify(game));
    }
  }

  /**
   * Set which leagues should be tracked by the manager.
   * Removes cached data and lastFetch entries for leagues that are not in the
   * provided list so the manager stops polling them.
   */
  setTrackedLeagues(leagues = []) {
    try {
      const keep = new Set(leagues);

      // Remove cache entries not requested
      for (const key of Array.from(this.cache.keys())) {
        const league = key.replace(/^games_/, '');
        if (!keep.has(league)) {
          this.cache.delete(key);
        }
      }

      // Remove lastFetch entries not requested
      for (const k of Array.from(this.lastFetch.keys())) {
        if (!keep.has(k)) {
          this.lastFetch.delete(k);
        }
      }

      for (const [league, request] of this.inFlightRequests) {
        if (!keep.has(league)) request.controller.abort();
      }

      // Persist cache changes
      this.saveCacheToStorage();
    } catch (e) {
      console.warn('setTrackedLeagues failed', e);
    }
  }

  /**
   * Initialize the incremental updates system
   */
  initialize(userRefreshInterval = 30) {
    this.userRefreshInterval = userRefreshInterval || 30;
    this.isEnabled = true;
    this.loadCacheFromStorage();
    if (typeof document !== 'undefined' && !this.visibilityListenerAttached) {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerAttached = true;
    }
    if (typeof document === 'undefined' || !document.hidden) this.startPeriodicUpdates();
  }

  /**
   * Add a change listener for real-time updates
   */
  addChangeListener(callback) {
    this.changeListeners.add(callback);
    return () => this.changeListeners.delete(callback);
  }

  addDebugListener(callback) {
    this.debugListeners.add(callback);
    return () => this.debugListeners.delete(callback);
  }

  getDebugState() {
    return {
      enabled: this.debugCaptureEnabled,
      logs: this.debugLogs.map(log => ({ ...log })),
    };
  }

  setDebugCaptureEnabled(enabled) {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.debugCaptureEnabled) return;

    if (nextEnabled) {
      this.debugCaptureEnabled = true;
      this.addDebugLog('Debug capture enabled');
    } else {
      this.addDebugLog('Debug capture disabled');
      this.debugCaptureEnabled = false;
      this.notifyDebugListeners();
    }
  }

  clearDebugLogs() {
    this.debugLogs = [];
    this.notifyDebugListeners();
  }

  addDebugLog(message, data = null) {
    if (!this.debugCaptureEnabled) return;
    this.debugLogs.unshift({ timestamp: Date.now(), message, data });
    if (this.debugLogs.length > DEBUG_LOG_LIMIT) {
      this.debugLogs.length = DEBUG_LOG_LIMIT;
    }
    this.notifyDebugListeners();
  }

  notifyDebugListeners() {
    const state = this.getDebugState();
    this.debugListeners.forEach(callback => {
      try {
        callback(state);
      } catch (error) {
        console.error('Error in incremental debug listener:', error);
      }
    });
  }

  /**
   * Get games with incremental update logic
   */
  async getGamesIncremental(leagues, forceRefresh = false, selectedDate = new Date()) {
    const selectedDateFilter = getDateFilter(selectedDate);
    if (this.selectedDate !== selectedDateFilter) {
      this.inFlightRequests.forEach(({ controller }) => controller.abort());
      this.inFlightRequests.clear();
      this.cache.clear();
      this.lastFetch.clear();
      this.previousDayCache.clear();
      this.selectedDate = selectedDateFilter;
    }

    // Defensive: Only fetch for valid, unique, non-empty string leagues
    const enabledLeagues = Array.isArray(leagues)
      ? [...new Set(leagues.filter(l => typeof l === 'string' && l.trim()))]
      : [];
    this.addDebugLog('Refresh started', {
      leagues: enabledLeagues,
      forceRefresh: Boolean(forceRefresh),
      date: selectedDateFilter,
    });
    const results = {};
    const updatePromises = [];

    // Ensure manager only tracks leagues the caller cares about. Remove any
    // previously tracked leagues that are not in the requested list so the
    // periodic updater doesn't continue polling them.
    try {
      const requestedSet = new Set(enabledLeagues);
      for (const tracked of Array.from(this.lastFetch.keys())) {
        if (!requestedSet.has(tracked)) {
          this.lastFetch.delete(tracked);
        }
      }
    } catch (e) {
      // ignore pruning errors
    }

    for (const league of enabledLeagues) {
      const cacheKey = `games_${league}`;
      const lastFetchTime = this.lastFetch.get(league) || 0;
      const now = Date.now();
      
      // Check if we need to fetch new data
      const shouldUpdate = forceRefresh || 
                          !this.cache.has(cacheKey) || 
                          (now - lastFetchTime) > this.getUpdateInterval(league);

      if (shouldUpdate) {
        updatePromises.push({ league, promise: this.fetchAndUpdateLeague(league, selectedDateFilter) });
      } else {
        // Use cached data
        results[league] = this.cache.get(cacheKey) || [];
      }
    }

    // Wait for all updates to finish. One failing league (e.g. a flaky OpenLigaDB request) must not
    // throw away the leagues that loaded, so failures are collected instead of rejecting everything.
    const outcomes = await Promise.allSettled(updatePromises.map(({ promise }) => promise));
    const failures = [];
    outcomes.forEach((outcome, index) => {
      const { league } = updatePromises[index];
      if (outcome.status === 'fulfilled') {
        // Return clones to callers to avoid exposing internal cache references
        results[league] = (outcome.value.games || []).map(g => this.cloneGame(g));
        return;
      }
      // The caller moved on (date or leagues changed): the whole result is obsolete.
      if (isAbortError(outcome.reason)) {
        this.addDebugLog('Refresh cancelled', { league });
        throw outcome.reason;
      }
      failures.push({ league, error: outcome.reason });
      results[league] = (this.cache.get(`games_${league}`) || []).map(g => this.cloneGame(g));
    });

    this.failedLeagues = failures.map(({ league }) => league);
    this.addDebugLog('Refresh completed', {
      requestedLeagues: enabledLeagues.length,
      refreshedLeagues: updatePromises.length,
      cachedLeagues: enabledLeagues.length - updatePromises.length,
      failedLeagues: failures.length,
    });
    if (failures.length > 0 && failures.length === enabledLeagues.length) {
      throw this.createLoadError(failures);
    }

    return results;
  }

  /**
   * Error for the case where every requested league failed. Names the leagues so the banner shows
   * what actually failed instead of a bare "The API request failed."
   */
  createLoadError(failures) {
    const names = failures.map(({ league }) => league.toUpperCase()).join(', ');
    const [{ error: first }] = failures;
    const reason = first instanceof Error ? first.message : 'The API request failed.';
    return new ApiError(`Could not load ${names}: ${reason}`, first?.status, first?.endpoint);
  }

  /**
   * Leagues that failed in the most recent getGamesIncremental call (empty when all succeeded).
   */
  getFailedLeagues() {
    return [...this.failedLeagues];
  }

  /**
   * Fetch and update data for a specific league
   */
  async fetchAndUpdateLeague(league, selectedDate = this.selectedDate ?? getDateString(new Date())) {
    const activeRequest = this.inFlightRequests.get(league);
    if (activeRequest && !activeRequest.controller.signal.aborted) return activeRequest.promise;
    if (activeRequest) this.inFlightRequests.delete(league);

    const controller = new AbortController();
    const promise = this.fetchAndUpdateLeagueRequest(league, controller.signal, selectedDate)
      .finally(() => {
        if (this.inFlightRequests.get(league)?.controller === controller) {
          this.inFlightRequests.delete(league);
        }
      });
    this.inFlightRequests.set(league, { controller, promise });
    return promise;
  }

  /**
   * Yesterday's games, only needed on the today view to carry over games that are still live or
   * just finished after midnight. Once every game on yesterday's scoreboard is final it cannot
   * change, so it is reused instead of being requested on every refresh (this halves the number of
   * ESPN requests per refresh). Anything not yet final keeps being fetched each time.
   */
  async getPreviousDayGames(league, previousDate, signal) {
    const cached = this.previousDayCache.get(league);
    if (
      cached &&
      cached.date === previousDate &&
      Date.now() - cached.fetchedAt < PREVIOUS_DAY_CACHE_TTL_MS
    ) {
      return cached.games;
    }

    const games = await fetchGames(league, previousDate, { signal });
    if (games.every(game => isGameFinal(game.status))) {
      this.previousDayCache.set(league, { date: previousDate, fetchedAt: Date.now(), games });
    } else {
      this.previousDayCache.delete(league);
    }
    return games;
  }

  async fetchAndUpdateLeagueRequest(league, signal, selectedDate = this.selectedDate ?? getDateString(new Date())) {
    const startedAt = Date.now();
    const startedAtPerformance = performance.now();
    this.addDebugLog('League refresh started', { league });

    try {
      const todayStr = getDateString(new Date());
      const previousDate = getPreviousDateFilter(selectedDate);
      const includeLiveCarryover = selectedDate === todayStr;
      const [selectedGames, previousGames] = await Promise.all([
        fetchGames(league, selectedDate, { signal }),
        ...(includeLiveCarryover ? [this.getPreviousDayGames(league, previousDate, signal)] : []),
      ]);

      // Carry over yesterday's games that are still ongoing (cross-midnight games),
      // or recently finished (started at noon or later so they're from today's slate).
      const carryoverGames = previousGames?.filter(game => {
        if (isGameOngoing(game.status)) return true;
        if (isGameFinal(game.status) && game.date instanceof Date) {
          return game.date.getHours() >= 12;
        }
        return false;
      }) ?? [];

      // Selected-date data takes precedence; append live games carried from the previous date.
      const selectedIds = new Set(selectedGames.map(g => g.id));
      const newGames = [
        ...selectedGames,
        ...carryoverGames.filter(g => !selectedIds.has(g.id))
      ];
      const cacheKey = `games_${league}`;
      const oldGames = this.cache.get(cacheKey) || [];
      
      // Detect changes
      const changes = this.detectChanges(oldGames, newGames, league);
      
      // Update cache (store cloned games to avoid sharing references)
      const cloned = newGames.map(g => this.cloneGame(g));
      this.cache.set(cacheKey, cloned);
      this.lastFetch.set(league, Date.now());
      
      // Save to localStorage
      this.saveCacheToStorage();
      
      // Always notify listeners: if changes, send them; otherwise, send a GAME_REFRESH event for all games
      if (changes.length > 0) {
        // Clone game objects on change payloads as well to be defensive
        const safeChanges = changes.map(c => ({ ...c, game: this.cloneGame(c.game) }));
        this.notifyChanges(safeChanges);
      } else {
        // No detected changes, but new data fetched: notify listeners with a GAME_REFRESH for each game
        const refreshEvents = (cloned || []).map(game => ({
          type: 'GAME_REFRESH',
          league,
          gameId: game.id,
          game,
          timestamp: Date.now()
        }));
        if (refreshEvents.length > 0) {
          this.notifyChanges(refreshEvents);
        }
      }
      this.recordRequestSample({
        league,
        startedAt,
        durationMs: performance.now() - startedAtPerformance,
        status: 'success',
        gameCount: newGames.length,
      });
      const changesByType = changes.reduce((counts, change) => {
        counts[change.type] = (counts[change.type] || 0) + 1;
        return counts;
      }, {});
      this.addDebugLog('League refresh completed', {
        league,
        games: newGames.length,
        changes: changes.length,
        changesByType,
      });
      return { league, games: newGames, changes };
    } catch (error) {
      this.recordRequestSample({
        league,
        startedAt,
        durationMs: performance.now() - startedAtPerformance,
        status: isAbortError(error) ? 'cancelled' : 'failed',
        gameCount: null,
        ...(isAbortError(error) ? {} : { failure: describeFailure(error) }),
      });
      this.addDebugLog(
        isAbortError(error) ? 'League refresh cancelled' : 'League refresh failed',
        {
          league,
          ...(isAbortError(error) ? {} : {
            errorType: typeof error?.name === 'string' ? error.name.slice(0, 40) : 'Error',
            ...(Number.isFinite(error?.status) ? { status: error.status } : {}),
          }),
        }
      );
      throw error;
    }
  }

  recordRequestSample(sample) {
    this.requestHistory.push(sample);
    if (this.requestHistory.length > 300) this.requestHistory.shift();
  }

  /**
   * Detect changes between old and new game data
   */
  detectChanges(oldGames, newGames, league) {
    const changes = [];
    const oldGameMap = new Map(oldGames.map(game => [game.id, game]));
    const newGameMap = new Map(newGames.map(game => [game.id, game]));

    // Check for new games
    newGames.forEach(newGame => {
      if (!oldGameMap.has(newGame.id)) {
        changes.push({
          type: 'NEW_GAME',
          league,
          gameId: newGame.id,
          game: newGame,
          timestamp: Date.now()
        });
      }
    });

    // Check for updated games
    newGames.forEach(newGame => {
      const oldGame = oldGameMap.get(newGame.id);
      if (oldGame) {
        const gameChanges = this.detectGameChanges(oldGame, newGame);
        if (gameChanges.length > 0) {
          changes.push({
            type: 'GAME_UPDATED',
            league,
            gameId: newGame.id,
            game: newGame,
            changes: gameChanges,
            timestamp: Date.now()
          });
        }
      }
    });

    // Check for removed games (rare, but possible)
    oldGames.forEach(oldGame => {
      if (!newGameMap.has(oldGame.id)) {
        changes.push({
          type: 'GAME_REMOVED',
          league,
          gameId: oldGame.id,
          game: oldGame,
          timestamp: Date.now()
        });
      }
    });

    return changes;
  }

  /**
   * Detect specific changes within a game
   */
  detectGameChanges(oldGame, newGame) {
    const changes = [];

    // Score changes
    if (oldGame.homeTeam.score !== newGame.homeTeam.score) {
      changes.push({
        field: 'homeScore',
        oldValue: oldGame.homeTeam.score,
        newValue: newGame.homeTeam.score,
        priority: 'HIGH'
      });
    }

    if (oldGame.awayTeam.score !== newGame.awayTeam.score) {
      changes.push({
        field: 'awayScore',
        oldValue: oldGame.awayTeam.score,
        newValue: newGame.awayTeam.score,
        priority: 'HIGH'
      });
    }

    // Status changes
    if (oldGame.status.type !== newGame.status.type) {
      changes.push({
        field: 'status',
        oldValue: oldGame.status.type,
        newValue: newGame.status.type,
        priority: 'HIGH'
      });
    }

    // Clock changes
    if (oldGame.status.displayClock !== newGame.status.displayClock) {
      changes.push({
        field: 'clock',
        oldValue: oldGame.status.displayClock,
        newValue: newGame.status.displayClock,
        priority: 'MEDIUM'
      });
    }

    // Period changes
    if (oldGame.status.period !== newGame.status.period) {
      changes.push({
        field: 'period',
        oldValue: oldGame.status.period,
        newValue: newGame.status.period,
        priority: 'MEDIUM'
      });
    }

    // Team name changes (rare)
    if (oldGame.homeTeam.name !== newGame.homeTeam.name) {
      changes.push({
        field: 'homeTeamName',
        oldValue: oldGame.homeTeam.name,
        newValue: newGame.homeTeam.name,
        priority: 'LOW'
      });
    }

    if (oldGame.awayTeam.name !== newGame.awayTeam.name) {
      changes.push({
        field: 'awayTeamName',
        oldValue: oldGame.awayTeam.name,
        newValue: newGame.awayTeam.name,
        priority: 'LOW'
      });
    }

    // Venue changes
    if (oldGame.venue !== newGame.venue) {
      changes.push({
        field: 'venue',
        oldValue: oldGame.venue,
        newValue: newGame.venue,
        priority: 'LOW'
      });
    }

    // Situation changes (e.g., down/distance, balls/strikes/outs, power play)
    try {
      const oldSit = oldGame.situation || null;
      const newSit = newGame.situation || null;
      // Use a JSON stringify comparison to detect any nested changes. This is
      // intentionally broad: situation updates are important to surface to the
      // UI even when scores/status haven't changed (e.g., down/distance updates).
      if (JSON.stringify(oldSit) !== JSON.stringify(newSit)) {
        changes.push({
          field: 'situation',
          oldValue: oldSit,
          newValue: newSit,
          priority: 'HIGH'
        });
      }
    } catch (e) {
      // If comparison fails for any reason, don't block other change detection
      // but log for debugging.
      console.warn('Failed to compare situation objects for game', oldGame.id, e);
    }

    return changes;
  }

  /**
   * Get appropriate update interval based on game states
   */
  getUpdateInterval(league) {
    // Always use the user setting (in seconds), fallback to 30s if not set
    return (this.userRefreshInterval || 30) * 1000;
  }

  /**
   * Notify all listeners of changes
   */
  notifyChanges(changes) {
    this.changeListeners.forEach(callback => {
      try {
        callback(changes);
      } catch (error) {
        console.error('Error in change listener:', error);
      }
    });
  }

  /**
   * Start periodic updates
   */
  startPeriodicUpdates() {
    if (!this.isEnabled) return;
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
    this.updateInterval = setInterval(() => {
      if (!document.hidden && !this.isUpdating) {
        this.performScheduledUpdates();
      }
    }, (this.userRefreshInterval || 30) * 1000);
  }

  /**
   * Perform scheduled updates for all cached leagues
   */
  async performScheduledUpdates() {
    if (!this.isEnabled || this.isUpdating) return;
    
    this.isUpdating = true;
    this.addDebugLog('Scheduled refresh started');
    
    try {
      const leagues = Array.from(this.lastFetch.keys());
      const updatePromises = leagues.map(league => {
        const lastFetch = this.lastFetch.get(league);
        const interval = this.getUpdateInterval(league);
        
        if (Date.now() - lastFetch >= interval) {
          return this.fetchAndUpdateLeague(league);
        }
        return null;
      }).filter(Boolean);

      await Promise.allSettled(updatePromises);
      this.addDebugLog('Scheduled refresh completed', { leagues: updatePromises.length });
    } catch (error) {
      this.addDebugLog('Scheduled refresh failed', {
        errorType: typeof error?.name === 'string' ? error.name.slice(0, 40) : 'Error',
      });
      console.error('Error in scheduled updates:', error);
    } finally {
      this.isUpdating = false;
    }
  }

  /**
   * Pause updates (when tab is hidden)
   */
  pauseUpdates() {
    const wasActive = Boolean(this.updateInterval || this.inFlightRequests.size);
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    this.inFlightRequests.forEach(({ controller }) => controller.abort());
    if (wasActive) this.addDebugLog('Updates paused');
  }

  /**
   * Resume updates (when tab becomes visible)
   */
  resumeUpdates() {
    if (!this.isEnabled || (typeof document !== 'undefined' && document.hidden)) return;
    this.addDebugLog('Updates resumed');
    this.startPeriodicUpdates();
    // Trigger immediate update when resuming
    setTimeout(() => {
      if (this.isEnabled) this.performScheduledUpdates();
    }, 100);
  }

  disableUpdates() {
    this.isEnabled = false;
    this.pauseUpdates();
    if (this.visibilityListenerAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerAttached = false;
    }
  }

  /**
   * Save cache to localStorage
   */
  // Disabled: No-op to avoid localStorage caching issues
  saveCacheToStorage() {}

  /**
   * Load cache from localStorage
   */
  // Disabled: No-op to avoid localStorage caching issues
  loadCacheFromStorage() {}

  /**
   * Clear all cached data
   */
  clearCache() {
    this.cache.clear();
    this.lastFetch.clear();
    this.previousDayCache.clear();
    // localStorage.removeItem('sportsApp_incrementalCache');
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      cachedLeagues: this.cache.size,
      totalGames: Array.from(this.cache.values()).reduce((sum, games) => sum + games.length, 0),
      lastUpdate: this.lastFetch.size ? Math.max(...Array.from(this.lastFetch.values())) : null,
      cacheSize: JSON.stringify(Object.fromEntries(this.cache)).length
    };
  }

  getRequestHistory() {
    return this.requestHistory.map(sample => ({ ...sample }));
  }

  /**
   * Cleanup resources
   */
  destroy() {
    this.disableUpdates();
    this.changeListeners.clear();
    this.cache.clear();
    this.lastFetch.clear();
    this.requestHistory = [];
    this.debugListeners.clear();
  }
}

// Create singleton instance
export const incrementalUpdatesManager = new IncrementalUpdatesManager();

// Export utility functions
export const initializeIncrementalUpdates = (userRefreshInterval = 30) => {
  incrementalUpdatesManager.initialize(userRefreshInterval);
};

export const disableIncrementalUpdates = () => {
  incrementalUpdatesManager.disableUpdates();
};

export const getGamesWithIncrementalUpdates = (leagues, forceRefresh = false, selectedDate) => {
  return incrementalUpdatesManager.getGamesIncremental(leagues, forceRefresh, selectedDate);
};

export const getFailedLeagues = () => incrementalUpdatesManager.getFailedLeagues();

export const setTrackedLeagues = (leagues) => {
  return incrementalUpdatesManager.setTrackedLeagues(leagues);
};

export const addChangeListener = (callback) => {
  return incrementalUpdatesManager.addChangeListener(callback);
};

export const addIncrementalDebugListener = (callback) => {
  return incrementalUpdatesManager.addDebugListener(callback);
};

export const getIncrementalDebugState = () => incrementalUpdatesManager.getDebugState();

export const setIncrementalDebugCapture = (enabled) => {
  incrementalUpdatesManager.setDebugCaptureEnabled(enabled);
};

export const clearIncrementalDebugLogs = () => {
  incrementalUpdatesManager.clearDebugLogs();
};

export const clearIncrementalCache = () => {
  incrementalUpdatesManager.clearCache();
};

export const getIncrementalCacheStats = () => {
  return incrementalUpdatesManager.getCacheStats();
};

export const getIncrementalRequestHistory = () => {
  return incrementalUpdatesManager.getRequestHistory();
};