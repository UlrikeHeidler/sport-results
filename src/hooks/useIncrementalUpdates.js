// React Hook for Incremental Updates
// Provides seamless integration with React components for real-time data updates

import { useState, useEffect, useCallback, useRef } from 'react';
import { debug } from '../utils/logger';
import { 
  initializeIncrementalUpdates, 
  disableIncrementalUpdates,
  getGamesWithIncrementalUpdates, 
  addChangeListener,
  getIncrementalCacheStats,
  getIncrementalRequestHistory,
  getFailedLeagues,
  setTrackedLeagues
} from '../services/incrementalUpdates';
import { isGameOngoing } from '../services/gameUtils';
import { isAbortError } from '../utils/errors';

/**
 * Custom hook for managing incremental updates in React components
 */
export const useIncrementalUpdates = (
  selectedLeagues = [],
  refreshInterval = 30,
  enabled = true,
  selectedDate,
) => {
  const [games, setGames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [failedLeagues, setFailedLeagues] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [updateStats, setUpdateStats] = useState({});
  const [recentChanges, setRecentChanges] = useState([]);
  
  // Refs for managing state
  const isInitialized = useRef(false);
  const changeListenerCleanup = useRef(null);
  const updateInProgress = useRef(false);
  const loadRequestId = useRef(0);

  /**
   * Initialize the incremental updates system
   */
  useEffect(() => {
    if (!enabled) {
      disableIncrementalUpdates();
      return undefined;
    }
    initializeIncrementalUpdates(refreshInterval);
    return disableIncrementalUpdates;
  }, [enabled, refreshInterval]);

  /**
   * Handle real-time changes from the incremental updates system
   */
  const handleChanges = useCallback((changes) => {
    // debug('Received incremental changes:', changes);
    
    // Update recent changes for debugging/monitoring
    setRecentChanges(prev => {
      const newChanges = [...changes, ...prev].slice(0, 50); // Keep last 50 changes
      return newChanges;
    });

    // Group changes by league for efficient updates
    const changesByLeague = changes.reduce((acc, change) => {
      if (!acc[change.league]) {
        acc[change.league] = [];
      }
      acc[change.league].push(change);
      return acc;
    }, {});

    // Apply changes to current games state
    setGames(prevGames => {
      const newGames = { ...prevGames };
      Object.entries(changesByLeague).forEach(([league, leagueChanges]) => {
        if (!newGames[league]) {
          newGames[league] = [];
        }
        leagueChanges.forEach(change => {
          switch (change.type) {
            case 'NEW_GAME':
              // Add new game if not already present
              if (!newGames[league].find(g => g.id === change.gameId)) {
                newGames[league] = [...newGames[league], change.game];
              }
              break;
            case 'GAME_UPDATED':
            case 'GAME_REFRESH':
              // Update existing game (or insert if missing)
              if (newGames[league].find(g => g.id === change.gameId)) {
                newGames[league] = newGames[league].map(game =>
                  game.id === change.gameId ? change.game : game
                );
              } else {
                newGames[league] = [...newGames[league], change.game];
              }
              break;
            case 'GAME_REMOVED':
              // Remove game
              newGames[league] = newGames[league].filter(game =>
                game.id !== change.gameId
              );
              break;
          }
        });
      });
      return newGames;
    });

    setLastUpdated(new Date());
  }, []);

  /**
   * Set up change listener
   */
  useEffect(() => {
    if (!enabled) return undefined;
    if (changeListenerCleanup.current) {
      changeListenerCleanup.current();
    }
    
    changeListenerCleanup.current = addChangeListener(handleChanges);
    
    return () => {
      if (changeListenerCleanup.current) {
        changeListenerCleanup.current();
      }
    };
  }, [enabled, handleChanges]);

  /**
   * Load games with incremental updates
   */
  const loadGames = useCallback(async (forceRefresh = false) => {
    if (!enabled) return;
    if (updateInProgress.current && !forceRefresh) {
      return;
    }

    const requestId = ++loadRequestId.current;
    updateInProgress.current = true;
    
    try {
      setLoading(true);
      setError(null);
      
      const gamesData = await getGamesWithIncrementalUpdates(selectedLeagues, forceRefresh, selectedDate);
      
      setGames(gamesData);
      setFailedLeagues(getFailedLeagues());
      setLastUpdated(new Date());
      
      // Update cache statistics
      const stats = getIncrementalCacheStats();
      setUpdateStats(stats);
      
    } catch (err) {
      if (requestId === loadRequestId.current && !isAbortError(err)) {
        setError(err instanceof Error ? err.message : 'Failed to load games.');
      }
    } finally {
      if (requestId === loadRequestId.current) {
        setLoading(false);
        updateInProgress.current = false;
      }
    }
  }, [enabled, selectedLeagues, refreshInterval, selectedDate]);

  /**
   * Force refresh all data
   */
  const forceRefresh = useCallback(() => {
    return loadGames(true);
  }, [loadGames]);

  /**
   * Load games when selected leagues change
   */
  useEffect(() => {
    if (!enabled) {
      setTrackedLeagues([]);
      setGames({});
      setLoading(false);
      setError(null);
      return;
    }

    // Tell the manager which leagues we want tracked and remove any cached
    // data for leagues the user has deselected. Then load current games.
    setTrackedLeagues(selectedLeagues || []);

    if (selectedLeagues.length > 0) {
      loadGames();
    } else {
      // If user has deselected all leagues, clear local games state
      setGames({});
    }
    return () => {
      loadRequestId.current += 1;
      updateInProgress.current = false;
    };
  }, [enabled, selectedLeagues, selectedDate, loadGames]);

  /**
   * Get change summary for UI display
   */
  const getChangeSummary = useCallback(() => {
    const now = Date.now();
    const recentChangesInLastMinute = recentChanges.filter(
      change => now - change.timestamp < 60000
    );

    const summary = {
      totalChanges: recentChanges.length,
      recentChanges: recentChangesInLastMinute.length,
      scoreChanges: recentChanges.filter(change => 
        change.type === 'GAME_UPDATED' && 
        change.changes?.some(c => c.field.includes('Score'))
      ).length,
      statusChanges: recentChanges.filter(change =>
        change.type === 'GAME_UPDATED' &&
        change.changes?.some(c => c.field === 'status')
      ).length,
      newGames: recentChanges.filter(change => change.type === 'NEW_GAME').length
    };

    return summary;
  }, [recentChanges]);

  /**
   * Get live games count
   */
  const getLiveGamesCount = useCallback(() => {
    let liveCount = 0;
    Object.values(games).forEach(leagueGames => {
      liveCount += leagueGames.filter(game => isGameOngoing(game.status)).length;
    });
    return liveCount;
  }, [games]);

  /**
   * Get update frequency based on current game states
   */
  const getUpdateFrequency = useCallback(() => {
    return `Every ${refreshInterval}s (user setting)`;
  }, [refreshInterval]);

  return {
    // Core data
    games,
    loading,
    error,
    failedLeagues,
    lastUpdated,
    
    // Actions
    loadGames,
    forceRefresh,
    
    // Monitoring and stats
    updateStats,
    recentChanges,
    changeSummary: getChangeSummary(),
    liveGamesCount: getLiveGamesCount(),
    updateFrequency: getUpdateFrequency(),
    
    // Utilities
    isUpdateInProgress: updateInProgress.current
  };
};

/**
 * Hook for monitoring incremental updates performance
 */
export const useIncrementalUpdatesMonitor = () => {
  const [stats, setStats] = useState({});
  const [requestHistory, setRequestHistory] = useState([]);
  const [isMonitoring, setIsMonitoring] = useState(false);

  useEffect(() => {
    if (!isMonitoring) return;

    const updateStats = () => {
      setStats(getIncrementalCacheStats());
      setRequestHistory(getIncrementalRequestHistory());
    };
    updateStats();
    const interval = setInterval(() => {
      updateStats();
    }, 1000);

    return () => clearInterval(interval);
  }, [isMonitoring]);

  const startMonitoring = useCallback(() => {
    setIsMonitoring(true);
  }, []);

  const stopMonitoring = useCallback(() => {
    setIsMonitoring(false);
  }, []);

  return {
    stats,
    requestHistory,
    isMonitoring,
    startMonitoring,
    stopMonitoring
  };
};

/**
 * Hook for debugging incremental updates
 */
export const useIncrementalUpdatesDebug = () => {
  const [debugInfo, setDebugInfo] = useState({
    enabled: false,
    logs: [],
    performance: {}
  });

  const enableDebug = useCallback(() => {
    setDebugInfo(prev => ({ ...prev, enabled: true }));
  }, []);

  const disableDebug = useCallback(() => {
    setDebugInfo(prev => ({ ...prev, enabled: false }));
  }, []);

  const addDebugLog = useCallback((message, data = null) => {
    if (!debugInfo.enabled) return;
    
    setDebugInfo(prev => ({
      ...prev,
      logs: [
        { timestamp: Date.now(), message, data },
        ...prev.logs.slice(0, 99) // Keep last 100 logs
      ]
    }));
  }, [debugInfo.enabled]);

  return {
    debugInfo,
    enableDebug,
    disableDebug,
    addDebugLog
  };
};