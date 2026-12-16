/**
 * Team directory: every team of every supported league, so the favorite / hidden team pickers can
 * search teams that are not playing today.
 *
 * Source: ESPN's team lists (and, for FBS/FCS, the standings, because ESPN's college-football team
 * list ignores the division and returns all divisions). Lists change rarely, so each league is cached
 * (memory + localStorage) for a week and requested at most once in that time. Leagues are requested
 * a few at a time and independently: one failing league never hides the others.
 *
 * Everything from the network and from localStorage is validated; nothing is trusted.
 * OpenLigaDB leagues (3. Liga, DEL, DEL2) are opt-in and have no team list: their teams still come
 * from loaded games.
 */

import { API_ENDPOINTS, AVAILABLE_LEAGUES, ESPN_STANDINGS_LEAGUES, OPENLIGADB_LEAGUES } from '../config/constants';
import { extractTeams } from './gameUtils';
import { requestJson } from './apiRequest';
import { isAbortError } from '../utils/errors';
import { normalizeTeamKey } from '../utils/teamKeys';

export const TEAM_DIRECTORY_STORAGE_KEY = 'sportsAppTeamDirectory';
export const TEAM_DIRECTORY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STORAGE_VERSION = 1;
const MAX_CONCURRENT_REQUESTS = 4;
const MAX_TEAMS_PER_LEAGUE = 1000;
const MAX_NAME_LENGTH = 120;
const MAX_ABBREVIATION_LENGTH = 16;
const MAX_STANDINGS_DEPTH = 6;
const SAFE_ID = /^[A-Za-z0-9_-]{1,24}$/;

/** Leagues that use the standings as their team list (see header comment). */
const STANDINGS_SOURCES = new Set(['fbs', 'fcs']);

/** The leagues with a team list: every supported league except the opt-in OpenLigaDB ones. */
export const DIRECTORY_LEAGUES = AVAILABLE_LEAGUES.filter(league => !OPENLIGADB_LEAGUES.includes(league));

const getSource = (league) => {
  if (STANDINGS_SOURCES.has(league)) {
    const url = ESPN_STANDINGS_LEAGUES[league]?.standingsEndpoint;
    return url ? { url, kind: 'standings' } : null;
  }
  const scoreboard = API_ENDPOINTS[league];
  if (!scoreboard) return null;
  // `lang=en` matters: ESPN's CDN only sends the CORS header (needed by browsers) for this URL form;
  // a plain `/teams?limit=500` is blocked in the browser.
  return { url: scoreboard.replace(/\/scoreboard(\?.*)?$/, '/teams?limit=500&lang=en'), kind: 'teams' };
};

// ── validation ───────────────────────────────────────────────────────────────

const cleanText = (value, maxLength) => {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, maxLength) : null;
};

/** One team record, or null when it is not usable. Only plain ids and bounded text get through. */
export const sanitizeTeam = (team) => {
  if (team === null || typeof team !== 'object') return null;
  const id = typeof team.id === 'number' ? String(team.id) : team.id;
  if (typeof id !== 'string' || !SAFE_ID.test(id)) return null;
  const name = cleanText(team.displayName ?? team.name, MAX_NAME_LENGTH);
  if (!name) return null;
  return { id, name, abbreviation: cleanText(team.abbreviation, MAX_ABBREVIATION_LENGTH) ?? name };
};

const collectStandingsTeams = (node, depth, out) => {
  if (!node || typeof node !== 'object' || depth > MAX_STANDINGS_DEPTH) return;
  if (Array.isArray(node.standings?.entries)) node.standings.entries.forEach(entry => out.push(entry?.team));
  if (Array.isArray(node.children)) node.children.forEach(child => collectStandingsTeams(child, depth + 1, out));
};

/** Extract and validate the teams of one league response. Throws when the shape is not recognised. */
export const parseTeamList = (json, kind) => {
  let raw;
  if (kind === 'standings') {
    raw = [];
    collectStandingsTeams(json, 0, raw);
  } else {
    const teams = json?.sports?.[0]?.leagues?.[0]?.teams;
    raw = Array.isArray(teams) ? teams.map(entry => entry?.team) : null;
  }
  if (!Array.isArray(raw)) throw new TypeError('Unexpected team list format.');

  const seen = new Set();
  const teams = [];
  for (const candidate of raw.slice(0, MAX_TEAMS_PER_LEAGUE)) {
    const team = sanitizeTeam(candidate);
    if (team && !seen.has(team.id)) {
      seen.add(team.id);
      teams.push(team);
    }
  }
  if (teams.length === 0) throw new TypeError('The team list was empty.');
  return teams;
};

// ── cache (memory + localStorage) ────────────────────────────────────────────

const memoryCache = new Map(); // league -> { savedAt, teams }

const isFreshEntry = (entry, now) =>
  entry && Number.isFinite(entry.savedAt) && entry.savedAt <= now + 60_000 && now - entry.savedAt < TEAM_DIRECTORY_TTL_MS;

const sanitizeStoredEntry = (entry) => {
  if (entry === null || typeof entry !== 'object' || !Number.isFinite(entry.savedAt) || !Array.isArray(entry.teams)) return null;
  const teams = entry.teams.slice(0, MAX_TEAMS_PER_LEAGUE).map(sanitizeTeam).filter(Boolean);
  return teams.length ? { savedAt: entry.savedAt, teams } : null;
};

const readStorage = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(TEAM_DIRECTORY_STORAGE_KEY) ?? 'null');
    if (!stored || stored.version !== STORAGE_VERSION || stored.leagues === null || typeof stored.leagues !== 'object') return {};
    const leagues = {};
    for (const league of DIRECTORY_LEAGUES) {
      const entry = Object.hasOwn(stored.leagues, league) ? sanitizeStoredEntry(stored.leagues[league]) : null;
      if (entry) leagues[league] = entry;
    }
    return leagues;
  } catch {
    return {}; // corrupt or unavailable storage: just refetch
  }
};

const writeStorage = () => {
  try {
    const leagues = Object.fromEntries(memoryCache);
    localStorage.setItem(TEAM_DIRECTORY_STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, leagues }));
  } catch {
    // Quota or private mode: the memory cache still works for this session.
  }
};

const getCached = (league, now) => {
  let entry = memoryCache.get(league);
  if (!entry) {
    const stored = readStorage()[league];
    if (stored) {
      memoryCache.set(league, stored);
      entry = stored;
    }
  }
  return isFreshEntry(entry, now) ? entry.teams : null;
};

export const clearTeamDirectoryCache = () => {
  memoryCache.clear();
  try { localStorage.removeItem(TEAM_DIRECTORY_STORAGE_KEY); } catch { /* nothing to clear */ }
};

// ── loading ──────────────────────────────────────────────────────────────────

const fetchLeagueTeams = async (league, { signal } = {}) => {
  const source = getSource(league);
  if (!source) throw new TypeError(`No team list for ${league}.`);
  return parseTeamList(await requestJson(source.url, { signal }), source.kind);
};

const runLimited = async (items, limit, worker) => {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  });
  await Promise.all(runners);
};

/**
 * Teams of all supported leagues, merged the same way as the teams of loaded games (a soccer club
 * once, with every competition it plays in; men's and women's college teams separate).
 * Resolves with `{ teams, failedLeagues }`; rejects only when the request was cancelled.
 */
export const loadTeamDirectory = async ({ signal, now = Date.now() } = {}) => {
  const byLeague = {};
  const failedLeagues = [];
  let wroteCache = false;

  await runLimited(DIRECTORY_LEAGUES, MAX_CONCURRENT_REQUESTS, async (league) => {
    const cached = getCached(league, now);
    if (cached) {
      byLeague[league] = cached;
      return;
    }
    try {
      const teams = await fetchLeagueTeams(league, { signal });
      memoryCache.set(league, { savedAt: now, teams });
      wroteCache = true;
      byLeague[league] = teams;
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) throw error;
      console.warn(`Team list for ${league.toUpperCase()} could not be loaded:`, error?.message ?? error);
      failedLeagues.push(league);
      // A stale copy is better than nothing for a search box.
      const stale = memoryCache.get(league)?.teams ?? readStorage()[league]?.teams;
      if (stale) byLeague[league] = stale;
    }
  });
  if (wroteCache) writeStorage();

  // extractTeams merges by team key, exactly like it does for teams found in games.
  const asGames = Object.fromEntries(
    Object.entries(byLeague).map(([league, teams]) => [league, teams.map(team => ({ homeTeam: team, awayTeam: team }))])
  );
  return { teams: extractTeams(asGames), failedLeagues: failedLeagues.sort() };
};

// ── combining with the teams of today's games ────────────────────────────────

/** Union of team lists by team key; the first list wins for the name, competitions are combined. */
export const mergeTeamLists = (...lists) => {
  const byKey = new Map();
  for (const list of lists) {
    for (const team of Array.isArray(list) ? list : []) {
      if (!team || typeof team.id !== 'string') continue;
      const key = normalizeTeamKey(team.id);
      const known = byKey.get(key);
      if (!known) {
        byKey.set(key, { ...team, id: team.id });
      } else {
        const leagues = new Set(`${known.league}, ${team.league}`.split(', ').filter(Boolean));
        known.league = [...leagues].sort().join(', ');
      }
    }
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
};

const fold = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Teams matching a search text (name, abbreviation or competition; ignores case and accents). */
export const searchTeams = (teams, query, limit = 100) => {
  const needle = fold(query).trim();
  if (!needle) return { matches: [], total: 0 };
  const all = (Array.isArray(teams) ? teams : []).filter(team =>
    fold(`${team.name} ${team.abbreviation ?? ''} ${team.league ?? ''}`).includes(needle)
  );
  return { matches: all.slice(0, limit), total: all.length };
};
