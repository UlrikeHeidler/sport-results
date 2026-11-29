/** ESPN transport, date aggregation, and summary request caching. */

import { ApiError, AppError, isAbortError, reportApiError } from '../utils/errors';
import { 
  API_ENDPOINTS, 
  isGameOngoing,
  isGameFinal
} from '../config/constants';
import { normalizeScoreboard } from './normalizeScoreboard';
import { requestJson } from './apiRequest';

const GAME_SUMMARY_CACHE_TTL_MS = 4000;
const gameSummaryCache = new Map();
const pendingGameSummaryRequests = new Map();

const normalizeApiError = (error, endpoint) => {
  if (error instanceof AppError) return error;
  return new ApiError(
    error instanceof Error ? error.message : 'The API returned an invalid response.',
    undefined,
    endpoint,
  );
};

/**
 * Date utilities for API requests
 */
export const getDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

const getDateRange = (days = 4) => {
  const today = new Date();
  const dates = [];
  
  for (let i = 0; i < days; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    dates.push(getDateString(date));
  }
  
  return dates;
};

export const getYesterdayDateString = () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getDateString(yesterday);
};

/**
 * Fetch games for a specific league
 * @param {string} league - The league to fetch games for
 * @param {string} dateFilter - Optional date filter (YYYYMMDD format)
 * @param {{signal?: AbortSignal}} options - Optional request cancellation
 * @returns {Promise<Array>} Array of game objects
 */
export const fetchGames = async (league, dateFilter = null, { signal } = {}) => {
  let url;

  try {
    const baseEndpoint = API_ENDPOINTS[league.toLowerCase()];
    if (!baseEndpoint) {
      throw new ApiError(`Unsupported league: ${league}`);
    }

    // Use provided date filter or today's date
    url = baseEndpoint;
    if (dateFilter) {
      const separator = baseEndpoint.includes('?') ? '&' : '?';
      url = `${baseEndpoint}${separator}dates=${dateFilter}`;
    } else {
      // Default to today's games
      const today = new Date();
      const month = String(today.getMonth() + 1).padStart(2, '0');
      const day = String(today.getDate()).padStart(2, '0');
      const dateStr = `${today.getFullYear()}${month}${day}`;
      const separator = baseEndpoint.includes('?') ? '&' : '?';
      url = `${baseEndpoint}${separator}dates=${dateStr}`;
    }
    
    // debug(`Fetching ${league} games from:`, url);
    
    const data = await requestJson(url, { signal });
    return normalizeScoreboard(data, league);
  } catch (error) {
    if (!signal?.aborted && !isAbortError(error)) {
      const apiError = normalizeApiError(error, url);
      reportApiError(apiError, `fetchGames (${league})`, url);
      throw apiError;
    }
    throw error;
  }
};

const fetchGamesByLeagueAndDates = async (leagues, dates, { signal } = {}) => {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(signal.reason);
  if (signal?.aborted) throw signal.reason || new DOMException('The request was aborted.', 'AbortError');
  signal?.addEventListener('abort', abortFromCaller, { once: true });

  try {
    const results = await Promise.all(
      leagues.flatMap(league =>
        dates.map(date =>
          fetchGames(league, date, { signal: controller.signal })
            .then(games => ({ league, games, date }))
        )
      )
    );

    return results.reduce((gamesByLeague, { league, games, date }) => {
      if (!gamesByLeague[league]) gamesByLeague[league] = [];
      gamesByLeague[league].push(...games.map(game => ({ ...game, _requestedDate: date })));
      return gamesByLeague;
    }, {});
  } catch (error) {
    controller.abort();
    throw error;
  } finally {
    signal?.removeEventListener('abort', abortFromCaller);
  }
};

/**
 * Get games for all supported leagues
 * @param {Array} selectedLeagues - Array of league names to fetch
 * @param {boolean} includeMultipleDays - Whether to fetch multiple days of games
 * @returns {Promise<Object>} Object with games grouped by league
 */
export const fetchAllGames = async (
  selectedLeagues = [],
  includeMultipleDays = false,
  options = {},
) => {
  // Only fetch leagues that are actually enabled
  const enabledLeagues = Array.isArray(selectedLeagues)
    ? [...new Set(selectedLeagues.filter(l => typeof l === 'string' && l.trim()))]
    : [];

  console.log('Fetching games for leagues:', enabledLeagues);

  if (!enabledLeagues.length) return {};

  if (includeMultipleDays) {
    // Fetch multiple days (legacy behavior)
    const dateRange = getDateRange();
    const gamesData = await fetchGamesByLeagueAndDates(enabledLeagues, dateRange, options);

    // Remove duplicates and filter by date range
    Object.keys(gamesData).forEach(league => {
      const uniqueGames = gamesData[league].filter((game, index, self) =>
        index === self.findIndex(g => g.id === game.id)
      );

      // Filter to only include today + next 3 days
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const maxDate = new Date(today);
      maxDate.setDate(today.getDate() + 3);

      gamesData[league] = uniqueGames
        .filter(game => {
          const gameDate = new Date(game.date);
          gameDate.setHours(0, 0, 0, 0);
          return gameDate >= today && gameDate <= maxDate;
        })
        .map(({ _requestedDate, ...game }) => game);
    });

    return gamesData;
  } else {
    // Fetch yesterday's and today's games so late-night events crossing midnight are preserved.
    const dateFilters = [getYesterdayDateString(), getDateString(new Date())];
    const gamesData = await fetchGamesByLeagueAndDates(enabledLeagues, dateFilters, options);

    const today = getDateString(new Date());
    const yesterday = getYesterdayDateString();

    Object.keys(gamesData).forEach(league => {
      const uniqueGames = gamesData[league].filter((game, index, self) =>
        index === self.findIndex(g => g.id === game.id)
      );

      gamesData[league] = uniqueGames
        .filter(game => {
          if (game._requestedDate === today) return true;
          if (game._requestedDate === yesterday) {
            return isGameOngoing(game.status) || isGameFinal(game.status);
          }
          return false;
        })
        .map(({ _requestedDate, ...game }) => game);
    });

    return gamesData;
  }
};

/**
 * Fetch per-game summary/boxscore for a specific event
 * @param {string} league - League identifier
 * @param {string} eventId - Event ID
 * @param {{signal?: AbortSignal}} options - Optional request cancellation
 * @returns {Promise<Object>} Game summary data
 */
export const fetchGameSummary = async (league, eventId, { signal } = {}) => {
  if (signal?.aborted) {
    throw signal.reason || new DOMException('The request was aborted.', 'AbortError');
  }

  const cacheKey = `${league.toLowerCase()}:${eventId}`;
  const now = Date.now();
  for (const [key, entry] of gameSummaryCache) {
    if (now - entry.fetchedAt >= GAME_SUMMARY_CACHE_TTL_MS) gameSummaryCache.delete(key);
  }
  const cached = gameSummaryCache.get(cacheKey);
  if (cached) return cached.data;

  let pending = pendingGameSummaryRequests.get(cacheKey);
  if (!pending) {
    const controller = new AbortController();
    pending = { controller, consumers: 0 };
    pending.promise = fetchGameSummaryUncached(league, eventId, {
      signal: controller.signal,
    })
      .then(data => {
      if (data) {
        if (gameSummaryCache.size >= 100) {
          gameSummaryCache.delete(gameSummaryCache.keys().next().value);
        }
        gameSummaryCache.set(cacheKey, { data, fetchedAt: Date.now() });
      }
      return data;
      })
      .finally(() => {
      if (pendingGameSummaryRequests.get(cacheKey) === pending) {
        pendingGameSummaryRequests.delete(cacheKey);
      }
      });
    pendingGameSummaryRequests.set(cacheKey, pending);
  }

  return new Promise((resolve, reject) => {
    pending.consumers += 1;
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', abort);
      pending.consumers -= 1;
      callback(value);
    };
    const abort = () => {
      finish(reject, signal.reason || new DOMException('The request was aborted.', 'AbortError'));
      if (pending.consumers === 0) {
      pending.controller.abort();
      pendingGameSummaryRequests.delete(cacheKey);
      }
    };

    signal?.addEventListener('abort', abort, { once: true });
    pending.promise.then(
      data => finish(resolve, data),
      error => finish(reject, error),
    );
  });
};

const fetchGameSummaryUncached = async (league, eventId, options = {}) => {
  let summaryEndpoint;
  try {
    const baseEndpoint = API_ENDPOINTS[league.toLowerCase()];
    if (!baseEndpoint) {
      throw new ApiError(`Unsupported league: ${league}`);
    }

    // Replace /scoreboard with /summary and append event id param
    summaryEndpoint = baseEndpoint.includes('/scoreboard')
      ? baseEndpoint.replace('/scoreboard', `/summary?event=${encodeURIComponent(eventId)}`)
      : `${baseEndpoint}/summary?event=${encodeURIComponent(eventId)}`;

    const data = await requestJson(summaryEndpoint, options);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ApiError('The API returned an invalid game summary.', undefined, summaryEndpoint);
    }
    return data;
  } catch (error) {
    if (!options.signal?.aborted && !isAbortError(error)) {
      const apiError = normalizeApiError(error, summaryEndpoint);
      reportApiError(apiError, 'fetchGameSummary', summaryEndpoint);
      throw apiError;
    }
    throw error;
  }
};
