import { ESPN_STANDINGS_LEAGUES } from '../config/constants';
import { requestJson } from './apiRequest';
import { safeImageUrl } from '../utils/safeUrl';

const CACHE_TTL_MS = 60_000;
const responseCache = new Map();

const requestCachedJson = async (url, { signal } = {}) => {
  if (signal?.aborted) {
    throw signal.reason || new DOMException('The request was aborted.', 'AbortError');
  }

  const cached = responseCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const data = await requestJson(url, { signal });
  responseCache.set(url, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  return data;
};

const getStatsByType = stats => new Map(
  (Array.isArray(stats) ? stats : []).map(stat => [
    stat.type,
    stat.value == null || !Number.isFinite(Number(stat.value)) ? null : Number(stat.value),
  ]),
);

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

// ESPN marks qualification and relegation places with a note such as
// { color: '#81D6AC', description: 'Champions League' }. The colour ends up in a style
// attribute, so only plain hex colours are accepted.
const getZoneNote = note => {
  const color = typeof note?.color === 'string' ? note.color.trim() : '';
  const description = typeof note?.description === 'string' ? note.description.trim() : '';
  return HEX_COLOR.test(color) && description ? { color, description } : null;
};

const getStandingRow = (entry, index, matchupTeamIds) => {
  const team = entry.team;
  if (team?.id == null || (!team.displayName && !team.name)) {
    throw new Error('ESPN returned a standings row without team details.');
  }

  const stats = getStatsByType(entry.stats);
  return {
    id: String(team.id),
    name: team.displayName || team.name,
    abbreviation: team.abbreviation || null,
    logo: safeImageUrl(team.logos?.[0]?.href ?? team.logo),
    rank: index + 1,
    note: getZoneNote(entry.note),
    wins: stats.get('wins') ?? null,
    draws: stats.get('ties') ?? null,
    losses: stats.get('losses') ?? null,
    gamesPlayed: stats.get('gamesplayed') ?? null,
    goalDifference: stats.get('pointdifferential') ?? null,
    points: stats.get('points') ?? null,
    winPercentage: stats.get('winpercent') ?? null,
    gamesBehind: stats.get('gamesbehind') ?? null,
    isMatchupTeam: matchupTeamIds.has(String(team.id)),
  };
};

const getMatchingStandingsGroups = (group, matchupTeamIds) => {
  const entries = group.standings?.entries;
  if (Array.isArray(entries) && entries.length > 0) {
    const rows = entries.map((entry, index) => getStandingRow(entry, index, matchupTeamIds));
    const childGroups = Array.isArray(group.children)
      ? group.children.flatMap(child => getMatchingStandingsGroups(child, matchupTeamIds))
      : [];
    if (childGroups.length) return childGroups;
    return rows.some(row => row.isMatchupTeam)
      ? [{
        id: String(group.id),
        name: group.name || group.shortName || 'Standings',
        isConference: group.isConference,
        tableFormat: group.tableFormat,
        rows,
      }]
      : [];
  }

  if (Array.isArray(group.children) && group.children.length > 0) {
    return group.children.flatMap(child => getMatchingStandingsGroups(child, matchupTeamIds));
  }

  if (Array.isArray(entries)) return [];
  throw new Error(`ESPN returned invalid standings for ${group.name || group.id || 'this group'}.`);
};

export const fetchEspnStandings = async (game, { signal } = {}) => {
  const league = String(game?.league || '').toLowerCase();
  const config = ESPN_STANDINGS_LEAGUES[league];
  if (!config) throw new Error(`Standings are not available for ${game?.league || 'this league'}.`);

  const seasonYear = Number(game.seasonYear);
  if (!Number.isInteger(seasonYear) || seasonYear < 1900) {
    throw new Error('Standings are unavailable because the season year is missing.');
  }

  const matchupTeamIds = new Set(
    [game.awayTeam, game.homeTeam]
      .map(team => team?.id)
      .filter(id => id != null)
      .map(String),
  );
  if (!matchupTeamIds.size || matchupTeamIds.size !== 2) {
    throw new Error('Standings are unavailable because matchup team IDs are missing.');
  }

  const url = new URL(config.standingsEndpoint);
  url.searchParams.set('season', String(seasonYear));
  const data = await requestCachedJson(url.toString(), { signal });
  const matchingGroups = getMatchingStandingsGroups(data, matchupTeamIds)
    .map(group => ({ ...group, tableFormat: config.tableFormat || 'record' }));
  if (!matchingGroups.length) {
    throw new Error('ESPN standings did not include either matchup team.');
  }

  const expandedGroups = await Promise.all(matchingGroups.map(async group => {
    if (!config.expandMatchedGroups || group.isConference === false) return group;
    const groupUrl = new URL(config.standingsEndpoint);
    groupUrl.searchParams.set('group', group.id);
    groupUrl.searchParams.set('season', String(seasonYear));
    const groupData = await requestCachedJson(groupUrl.toString(), { signal });
    const childGroups = getMatchingStandingsGroups(groupData, matchupTeamIds);
    return childGroups.length ? childGroups : [group];
  }));

  return [...new Map(expandedGroups.flat().map(group => [group.id, group])).values()]
    .map(({ isConference, ...group }) => group);
};
