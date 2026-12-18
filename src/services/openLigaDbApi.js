import { requestJson } from './apiRequest';
import { OPENLIGADB_LEAGUES } from '../config/constants';
import { safeImageUrl } from '../utils/safeUrl';

const API_BASE_URL = 'https://api.openligadb.de/getmatchdata';
const OPENLIGADB_REQUEST_INTERVAL_MS = 60_000;
const CACHE_TTL_MS = OPENLIGADB_REQUEST_INTERVAL_MS;
// Season data older than CACHE_TTL_MS is still served immediately while a refresh runs in the
// background (the refresh waits its turn behind the request spacing, which can take minutes).
// Past this age we wait for fresh data instead.
const MAX_STALE_MS = 10 * 60_000;
const ENABLED_COOKIE = 'openLigaDbEnabled';
const OPENLIGADB_TIME_ZONE = 'Europe/Berlin';
const seasonCache = new Map();
const pendingSeasonRequests = new Map();
const startupRequestedLeagues = new Set();
let requestQueue = Promise.resolve();
let lastRequestStartedAt = null;
let enabled = typeof document !== 'undefined' && document.cookie
  .split('; ')
  .some(cookie => cookie === `${ENABLED_COOKIE}=true`);
let enablementController = new AbortController();

export const isOpenLigaDbEnabled = () => enabled;

export const setOpenLigaDbEnabled = value => {
  const nextEnabled = Boolean(value);
  if (typeof document !== 'undefined') {
    document.cookie = `${ENABLED_COOKIE}=${nextEnabled}; Max-Age=31536000; path=/; SameSite=Lax; Secure`;
  }

  if (enabled === nextEnabled) return;
  enabled = nextEnabled;

  if (!enabled) {
    enablementController.abort();
    enablementController = new AbortController();
    seasonCache.clear();
    pendingSeasonRequests.clear();
    startupRequestedLeagues.clear();
  }
};

const requestOpenLigaDb = (endpoint, league) => {
  const requestController = enablementController;
  let releaseQueue;
  const release = () => {
    releaseQueue?.();
    releaseQueue = null;
  };
  const request = requestQueue.then(async () => {
    try {
      if (!enabled || requestController.signal.aborted) {
        throw new DOMException('OpenLigaDB access is disabled.', 'AbortError');
      }

      const isStartupRequest = !startupRequestedLeagues.has(league);
      if (!isStartupRequest && lastRequestStartedAt !== null) {
        const waitMs = Math.max(
          0,
          lastRequestStartedAt + OPENLIGADB_REQUEST_INTERVAL_MS - Date.now()
        );
        if (waitMs > 0) {
          await new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
              requestController.signal.removeEventListener('abort', abort);
              resolve();
            }, waitMs);
            const abort = () => {
              clearTimeout(timeoutId);
              reject(new DOMException('OpenLigaDB access is disabled.', 'AbortError'));
            };
            requestController.signal.addEventListener('abort', abort, { once: true });
          });
        }
      }

      if (!enabled || requestController.signal.aborted) {
        throw new DOMException('OpenLigaDB access is disabled.', 'AbortError');
      }

      startupRequestedLeagues.add(league);
      lastRequestStartedAt = Date.now();
      const response = requestJson(endpoint, { signal: requestController.signal });
      release();
      return response;
    } catch (error) {
      release();
      throw error;
    }
  });
  requestQueue = new Promise(resolve => {
    releaseQueue = resolve;
  });
  return request;
};

export const getOpenLigaDbSeasonYear = dateFilter => {
  const year = Number(dateFilter.slice(0, 4));
  const month = Number(dateFilter.slice(4, 6));
  return month >= 7 ? year : year - 1;
};

export const getOpenLigaDbDateKey = (date, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) => {
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const parts = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return `${parts.year}${parts.month}${parts.day}`;
};

const getMatchDate = match => {
  const date = new Date(match.matchDateTimeUTC || match.matchDateTime);
  if (!Number.isFinite(date.getTime())) {
    throw new TypeError(`Invalid match date for OpenLigaDB match ${match.matchID}.`);
  }
  return date;
};

const parseOpenLigaDbDateTime = value => {
  if (typeof value !== 'string') return null;
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/);
  if (!match) return null;

  const [, year, month, day, hour, minute, second = '0', fraction = '0'] = match;
  const localTimeAsUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(fraction.padEnd(3, '0').slice(0, 3))
  );
  let timestamp = localTimeAsUtc;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: OPENLIGADB_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(timestamp)).map(({ type, value: part }) => [type, part]));
    const renderedAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second)
    );
    timestamp += localTimeAsUtc - renderedAsUtc;
  }

  return new Date(timestamp);
};

const isRecord = value => value !== null && typeof value === 'object';

// A team's score in one result or goal entry: the final-result field, else the running-score
// field, else 0. The entry may be missing or malformed, so nothing is read from it unchecked.
const readTeamScore = (entry, pointsKey, scoreKey) => {
  const points = isRecord(entry) ? entry[pointsKey] : undefined;
  if (Number.isFinite(points)) return points;
  const score = isRecord(entry) ? entry[scoreKey] : undefined;
  return Number.isFinite(score) ? score : 0;
};

const getMatchScore = match => {
  // OpenLigaDB is a third-party API: skip null or non-object entries in the lists.
  const results = (Array.isArray(match.matchResults) ? match.matchResults : []).filter(isRecord);
  const finalResult = results.find(result => result.resultTypeKind === 'After90Minutes');
  const latestResult = [...results].sort(
    (first, second) => (second.resultOrderID ?? 0) - (first.resultOrderID ?? 0)
  )[0];
  // The running score of the last goal that actually carries one.
  const latestGoal = Array.isArray(match.goals)
    ? match.goals
      .filter(goal => isRecord(goal) && Number.isFinite(goal.scoreTeam1) && Number.isFinite(goal.scoreTeam2))
      .at(-1)
    : null;
  const result = match.matchIsFinished
    ? finalResult ?? latestResult
    : latestGoal ?? latestResult;

  return {
    home: readTeamScore(result, 'pointsTeam1', 'scoreTeam1'),
    away: readTeamScore(result, 'pointsTeam2', 'scoreTeam2'),
  };
};

const normalizeOpenLigaGoals = (goals, team1, team2) => {
  if (!Array.isArray(goals)) return [];

  const team1Id = String(team1.teamId ?? team1.teamName);
  const team2Id = String(team2.teamId ?? team2.teamName);

  return goals.flatMap(goal => {
    if (!isRecord(goal)) return [];
    const scoringTeamId = String(goal.scoringTeamId ?? '');
    const scoringTeam = scoringTeamId === team1Id
      ? team1Id
      : scoringTeamId === team2Id ? team2Id : null;
    if (!scoringTeam) return [];

    const creditedTeam = goal.isOwnGoal
      ? scoringTeam === team1Id ? team2Id : team1Id
      : scoringTeam;
    const tags = [
      goal.isOwnGoal ? 'own goal' : '',
      goal.isPenalty ? 'penalty' : '',
    ].filter(Boolean);

    return [{
      minute: goal.matchMinute == null ? '' : `${goal.matchMinute}'`,
      type: { text: goal.isOwnGoal ? 'Own Goal' : 'Goal' },
      team: creditedTeam,
      description: [goal.goalGetterName, ...tags.map(tag => `(${tag})`)]
        .filter(Boolean)
        .join(' '),
    }];
  });
};

const awaitWithSignal = (promise, signal) => {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(signal.reason || new DOMException('The request was aborted.', 'AbortError'));
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', abort);
    const abort = () => {
      cleanup();
      reject(signal.reason || new DOMException('The request was aborted.', 'AbortError'));
    };

    signal.addEventListener('abort', abort, { once: true });
    promise.then(
      value => {
        cleanup();
        resolve(value);
      },
      error => {
        cleanup();
        reject(error);
      }
    );
  });
};

export const normalizeOpenLigaMatch = (match, league, now = new Date()) => {
  if (!match || match.matchID == null || !match.team1?.teamName || !match.team2?.teamName) {
    throw new TypeError('OpenLigaDB returned a match without an ID or both teams.');
  }

  const date = getMatchDate(match);
  const lastUpdated = parseOpenLigaDbDateTime(match.lastUpdateDateTime);
  const resultsPending = date < now &&
    lastUpdated instanceof Date &&
    Number.isFinite(lastUpdated.getTime()) &&
    lastUpdated < date;
  const elapsedMs = now.getTime() - date.getTime();
  const isLive = !match.matchIsFinished && elapsedMs >= 0 && elapsedMs <= 3 * 60 * 60 * 1000;
  const isCompleted = Boolean(match.matchIsFinished || resultsPending);
  const statusType = isCompleted
    ? 'STATUS_FINAL'
    : isLive ? 'STATUS_IN_PROGRESS' : 'STATUS_SCHEDULED';
  const score = resultsPending
    ? { home: '-', away: '-' }
    : getMatchScore(match);
  const createTeam = (team, teamScore, opponentScore) => ({
    id: String(team.teamId ?? team.teamName),
    name: team.teamName,
    abbreviation: team.shortName || team.tla || team.teamName,
    score: String(teamScore),
    logo: safeImageUrl(team.teamIconUrl),
    winner: Boolean(match.matchIsFinished && teamScore > opponentScore),
  });

  return {
    id: String(match.matchID),
    league: league.toUpperCase(),
    snapshotFetchedAt: now.getTime(),
    status: {
      type: statusType,
      displayClock: '',
      period: isLive && elapsedMs >= 45 * 60 * 1000 ? 2 : isLive ? 1 : 0,
      completed: isCompleted,
      resultsPending,
      shortDetail: resultsPending
        ? 'pending results'
        : match.matchIsFinished ? 'Final' : isLive ? 'Live' : 'Scheduled',
    },
    homeTeam: createTeam(match.team1, score.home, score.away),
    awayTeam: createTeam(match.team2, score.away, score.home),
    goals: league.toLowerCase() === 'bl3'
      ? normalizeOpenLigaGoals(match.goals, match.team1, match.team2)
      : [],
    situation: {},
    date,
    venue: match.location?.locationName || 'TBD',
    finishedAt: isCompleted ? now : null,
  };
};

const fetchSeasonGames = async (league, seasonYear, signal) => {
  if (!enabled) return [];

  const cacheKey = `${league}-${seasonYear}`;
  const endpoint = `${API_BASE_URL}/${league}/${seasonYear}`;
  const cached = seasonCache.get(cacheKey);
  const cacheAgeMs = cached ? Date.now() - cached.fetchedAt : Infinity;
  if (cacheAgeMs < CACHE_TTL_MS) return cached.games;

  if (!pendingSeasonRequests.has(cacheKey)) {
    let request;
    request = (async () => {
      try {
        const data = await requestOpenLigaDb(endpoint, league);
        if (!Array.isArray(data)) {
          throw new TypeError('OpenLigaDB returned an invalid match list.');
        }
        const now = new Date();
        const games = data.map(match => normalizeOpenLigaMatch(match, league, now));
        seasonCache.set(cacheKey, { fetchedAt: Date.now(), games });
        return games;
      } finally {
        if (pendingSeasonRequests.get(cacheKey) === request) {
          pendingSeasonRequests.delete(cacheKey);
        }
      }
    })();
    pendingSeasonRequests.set(cacheKey, request);
  }
  const pending = pendingSeasonRequests.get(cacheKey);

  // Stale-while-revalidate: the season list does not change when the user just switches date,
  // so show what we have and let the (rate-limited) refresh finish in the background. A failed
  // background refresh is retried by the next call and must not surface as an unhandled rejection.
  if (cached && cacheAgeMs < MAX_STALE_MS) {
    pending.catch(() => {});
    return cached.games;
  }

  return awaitWithSignal(pending, signal);
};

export const fetchOpenLigaDbGames = async (
  league,
  dateFilter,
  { signal, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {},
) => {
  if (!enabled) return [];
  if (signal?.aborted) {
    throw signal.reason || new DOMException('The request was aborted.', 'AbortError');
  }
  const normalizedLeague = league.toLowerCase();
  if (!OPENLIGADB_LEAGUES.includes(normalizedLeague)) {
    throw new TypeError(`Unsupported OpenLigaDB league: ${league}`);
  }

  const seasonYear = getOpenLigaDbSeasonYear(dateFilter);
  const seasonGames = await fetchSeasonGames(normalizedLeague, seasonYear, signal);
  return seasonGames.filter(game => getOpenLigaDbDateKey(game.date, timeZone) === dateFilter);
};

export const clearOpenLigaDbCache = () => {
  seasonCache.clear();
  pendingSeasonRequests.clear();
  startupRequestedLeagues.clear();
  requestQueue = Promise.resolve();
  lastRequestStartedAt = null;
};
