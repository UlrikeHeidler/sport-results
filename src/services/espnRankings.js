import { ESPN_STANDINGS_LEAGUES } from '../config/constants';
import { requestCachedJson } from './cachedJson';
import { safeImageUrl } from '../utils/safeUrl';

const MAX_RANK = 25;

const toPositiveInteger = value => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
};

const toFiniteNumber = value => {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const getTeamName = team => (
  team.displayName
  || [team.location, team.name].filter(Boolean).join(' ')
  || team.nickname
  || team.shortDisplayName
  || null
);

const getPollRow = (entry, matchupTeamIds) => {
  const team = entry?.team;
  const rank = toPositiveInteger(entry?.current);
  const name = team ? getTeamName(team) : null;
  if (team?.id == null || rank == null || !name) return null;

  return {
    id: String(team.id),
    name,
    abbreviation: team.abbreviation || null,
    logo: safeImageUrl(team.logos?.[0]?.href ?? team.logo),
    rank,
    // ESPN sends 0 for a team that was not ranked the week before.
    previousRank: toPositiveInteger(entry.previous),
    points: toFiniteNumber(entry.points),
    record: typeof entry.recordSummary === 'string' && entry.recordSummary.trim()
      ? entry.recordSummary.trim()
      : null,
    isMatchupTeam: matchupTeamIds.has(String(team.id)),
  };
};

const getPoll = (poll, index, matchupTeamIds) => {
  const rows = (Array.isArray(poll?.ranks) ? poll.ranks : [])
    .map(entry => getPollRow(entry, matchupTeamIds))
    .filter(Boolean)
    .sort((a, b) => a.rank - b.rank);

  const name = poll?.name || poll?.shortName || 'Rankings';
  return {
    id: String(poll?.id ?? poll?.type ?? index),
    name,
    shortName: poll?.shortName || name,
    rows,
  };
};

/**
 * True when at least one of the two teams carries a top-25 ranking from the scoreboard.
 */
export const hasRankedTeam = game => [game?.awayTeam, game?.homeTeam].some(team => {
  const ranking = Number(team?.ranking);
  return team?.ranking != null && team.ranking !== '' && Number.isInteger(ranking)
    && ranking >= 1 && ranking <= MAX_RANK;
});

/**
 * Whether rankings can be shown for this game: the league needs a rankings endpoint and
 * one of the teams has to be ranked.
 */
export const canShowRankings = game => {
  const config = ESPN_STANDINGS_LEAGUES[String(game?.league || '').toLowerCase()];
  return Boolean(config?.rankingsEndpoint) && hasRankedTeam(game);
};

/**
 * Fetches the polls for a game's league and keeps those that rank at least one of the teams.
 * Resolves to an empty list when there is nothing to show.
 */
export const fetchEspnRankings = async (game, { signal } = {}) => {
  if (!canShowRankings(game)) return [];

  const config = ESPN_STANDINGS_LEAGUES[String(game.league).toLowerCase()];
  const matchupTeamIds = new Set(
    [game.awayTeam, game.homeTeam]
      .map(team => team?.id)
      .filter(id => id != null)
      .map(String),
  );

  const data = await requestCachedJson(config.rankingsEndpoint, { signal });
  const polls = Array.isArray(data?.rankings) ? data.rankings : [];

  return polls
    .map((poll, index) => getPoll(poll, index, matchupTeamIds))
    .filter(poll => poll.rows.some(row => row.isMatchupTeam));
};
