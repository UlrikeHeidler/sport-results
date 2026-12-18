/**
 * Team schedule: the last results and the next games of one team, across every competition we
 * support for its sport (a club that plays in the Bundesliga, the DFB-Pokal and the Champions League
 * gets one merged list).
 *
 * Source: ESPN's `/teams/{id}/schedule`, one request per competition (two for soccer, whose played
 * games and upcoming fixtures are separate lists; two season types for the other sports). Soccer team ids are shared by
 * all ESPN soccer competitions, so the same id is asked in each of them (a competition the team is
 * not in answers with an empty list or a 4xx, which just means "no games there"). Other sports have
 * one competition each; ids are NOT shared between e.g. men's and women's college basketball or
 * between the NFL and college football, so those are never mixed.
 *
 * Everything from ESPN is validated and bounded; nothing is rendered as markup.
 */

import { API_ENDPOINTS } from '../config/constants';
import { requestCachedJson } from './cachedJson';
import { ApiError, isAbortError } from '../utils/errors';
import { safeImageUrl } from '../utils/safeUrl';

export const SCHEDULE_COUNT = 5;

/** Competitions whose team ids are shared, so a team's games in all of them belong together. */
const SHARED_ID_FAMILIES = [
  // The women's World Cup (fifa_wwc) is not here: women's national teams have their own ids.
  ['bundesliga1', 'bundesliga2', 'dfb_pokal', 'ucl', 'mls', 'fifa_world', 'uefa_nations', 'wcq_uefa', 'uefa_euro'],
];

const SAFE_ID = /^[A-Za-z0-9_-]{1,24}$/;
const MAX_EVENTS_PER_RESPONSE = 500;
const MAX_TEXT_LENGTH = 80;
// A "scheduled" game this far in the past was most likely postponed; do not list it as upcoming.
const STALE_SCHEDULED_MS = 12 * 60 * 60 * 1000;
// Regular season and postseason are separate ESPN requests for the non-soccer sports.
const SEASON_TYPES = [2, 3];

const getBaseUrl = league => {
  const scoreboard = Object.hasOwn(API_ENDPOINTS, league) ? API_ENDPOINTS[league] : null;
  return scoreboard ? scoreboard.replace(/\/scoreboard(\?.*)?$/, '') : null;
};

/** The competitions to ask for a team that played in `league`. Empty when none is supported. */
export const getScheduleLeagues = (league) => {
  const key = String(league ?? '').toLowerCase();
  if (!getBaseUrl(key)) return [];
  return SHARED_ID_FAMILIES.find(family => family.includes(key)) ?? [key];
};

export const canShowTeamSchedule = (league, teamId) =>
  getScheduleLeagues(league).length > 0 && SAFE_ID.test(String(teamId ?? ''));

const isSoccerFamily = league => SHARED_ID_FAMILIES.some(family => family.includes(league));

const buildUrls = (league, teamId) => {
  const base = `${getBaseUrl(league)}/teams/${encodeURIComponent(teamId)}/schedule?lang=en`;
  // ESPN's soccer schedule lists only played games; the upcoming fixtures are a separate request.
  return isSoccerFamily(league) ? [base, `${base}&fixture=true`] : SEASON_TYPES.map(type => `${base}&seasontype=${type}`);
};

// ── validation ───────────────────────────────────────────────────────────────

const cleanText = (value) => {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, MAX_TEXT_LENGTH) : null;
};

const toScore = (score) => {
  const raw = score !== null && typeof score === 'object' ? (score.value ?? score.displayValue) : score;
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 && number < 10_000 ? number : null;
};

const toTeam = (team) => {
  const name = cleanText(team?.displayName ?? team?.name ?? team?.shortDisplayName);
  if (!name) return null;
  return {
    id: team?.id == null ? null : String(team.id),
    name,
    abbreviation: cleanText(team?.abbreviation) ?? name,
    logo: safeImageUrl(team?.logos?.[0]?.href ?? team?.logo),
  };
};

/** One ESPN event as a plain game row, or null when it is unusable or not about `teamId`. */
export const parseScheduleEvent = (event, league, teamId) => {
  if (event === null || typeof event !== 'object') return null;
  const id = typeof event.id === 'string' || typeof event.id === 'number' ? String(event.id) : null;
  const date = Date.parse(event.date);
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors;
  const state = competition?.status?.type?.state;
  if (!id || !SAFE_ID.test(id) || !Number.isFinite(date) || !Array.isArray(competitors) || competitors.length !== 2) return null;
  if (state !== 'pre' && state !== 'in' && state !== 'post') return null;

  const own = competitors.find(competitor => String(competitor?.team?.id ?? competitor?.id) === String(teamId));
  const other = competitors.find(competitor => competitor !== own);
  const opponent = toTeam(other?.team);
  if (!own || !opponent) return null;

  const completed = state === 'post' && competition.status.type.completed === true;
  const ownScore = toScore(own.score);
  const otherScore = toScore(other.score);
  const hasScore = state !== 'pre' && ownScore !== null && otherScore !== null;

  let result = null;
  if (completed && hasScore) {
    if (own.winner === true) result = 'W';
    else if (other.winner === true) result = 'L';
    else result = ownScore === otherScore ? 'D' : (ownScore > otherScore ? 'W' : 'L');
  }

  return {
    key: `${league}:${id}`,
    league,
    date,
    state,
    completed,
    isHome: own.homeAway === 'home',
    opponent,
    score: hasScore ? { own: ownScore, opponent: otherScore } : null,
    result,
    detail: state === 'in' ? cleanText(competition.status.type.shortDetail) : null,
  };
};

export const parseScheduleResponse = (json, league, teamId) => {
  const events = Array.isArray(json?.events) ? json.events.slice(0, MAX_EVENTS_PER_RESPONSE) : [];
  return events.map(event => parseScheduleEvent(event, league, teamId)).filter(Boolean);
};

/** Last results (newest first) and next games (soonest first) out of all parsed games. */
export const pickGames = (games, now = Date.now(), count = SCHEDULE_COUNT) => {
  const unique = [...new Map(games.map(game => [game.key, game])).values()];
  const recent = unique
    .filter(game => game.completed)
    .sort((a, b) => b.date - a.date)
    .slice(0, count);
  const upcoming = unique
    .filter(game => game.state === 'in' || (game.state === 'pre' && game.date > now - STALE_SCHEDULED_MS))
    .sort((a, b) => a.date - b.date)
    .slice(0, count);
  return { recent, upcoming };
};

// ── loading ──────────────────────────────────────────────────────────────────

const isTeamNotFound = error => error instanceof ApiError && error.status >= 400 && error.status < 500;

/**
 * Resolves with `{ recent, upcoming, failedLeagues }`. A competition that fails is reported in
 * `failedLeagues` and never hides the others; it rejects only when every request failed or the
 * request was cancelled.
 */
export const fetchTeamSchedule = async ({ league, teamId }, { signal, now = Date.now() } = {}) => {
  if (!canShowTeamSchedule(league, teamId)) {
    throw new Error('The schedule is not available for this team.');
  }

  const requests = getScheduleLeagues(league).flatMap(scheduleLeague =>
    buildUrls(scheduleLeague, teamId).map(url => ({ scheduleLeague, url })));

  const settled = await Promise.allSettled(requests.map(async ({ scheduleLeague, url }) =>
    parseScheduleResponse(await requestCachedJson(url, { signal }), scheduleLeague, teamId)));

  if (signal?.aborted || settled.some(item => item.status === 'rejected' && isAbortError(item.reason))) {
    throw signal?.reason ?? new DOMException('The request was aborted.', 'AbortError');
  }

  const games = [];
  const failed = new Set();
  let succeeded = 0;
  settled.forEach((item, index) => {
    const { scheduleLeague } = requests[index];
    if (item.status === 'fulfilled') {
      succeeded += 1;
      games.push(...item.value);
    } else if (isTeamNotFound(item.reason)) {
      succeeded += 1; // the team simply is not in that competition
    } else {
      console.warn(`Schedule for ${scheduleLeague.toUpperCase()} could not be loaded:`, item.reason?.message ?? item.reason);
      failed.add(scheduleLeague);
    }
  });

  if (succeeded === 0) throw new Error('The schedule could not be loaded. Please try again.');
  return { ...pickGames(games, now), failedLeagues: [...failed].sort() };
};
