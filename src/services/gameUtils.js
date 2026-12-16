// Re-export utility functions from centralized constants.
export {
  isGameOngoing,
  isGameInBreak,
  isGameFinal,
  isGameScheduled,
  getLeagueColors,
  getLeagueInfo
} from '../config/constants';

import { isGameFinal } from '../config/constants';
import { getSharedScope, getTeamKey, toTeamKeySet } from '../utils/teamKeys';

export const extractTeams = (gamesData) => {
  const byId = new Map();

  Object.entries(gamesData).forEach(([league, games]) => {
    // Competitions that share one team namespace (all soccer, FBS + FCS) list a team once, with the
    // competitions it was seen in; every other league keeps `${league}${teamId}`.
    const scope = getSharedScope(league);
    games.forEach(game => {
      [game.homeTeam, game.awayTeam].forEach(team => {
        const uniqueId = (scope ?? league) + team.id;
        const leagueName = league.toUpperCase();
        const known = byId.get(uniqueId);
        if (!known) {
          byId.set(uniqueId, {
            id: uniqueId,
            name: team.name,
            abbreviation: team.abbreviation,
            leagues: [leagueName]
          });
        } else if (!known.leagues.includes(leagueName)) {
          known.leagues.push(leagueName);
        }
      });
    });
  });

  return [...byId.values()]
    .map(({ leagues, ...team }) => ({ ...team, league: leagues.sort().join(', ') }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * Team keys are `${scope}${teamId}` (see utils/teamKeys): the league for most leagues, one shared
 * scope for all soccer competitions and for FBS/FCS. Compared case-insensitively, and keys saved by
 * older versions (`ucl132`) still match. A game counts as a favorite when either team is in the list.
 */
export const isFavoriteGame = (game, favoriteTeams) => {
  if (!game || !Array.isArray(favoriteTeams) || favoriteTeams.length === 0) return false;
  const favorites = toTeamKeySet(favoriteTeams);
  return [game.homeTeam, game.awayTeam].some(
    team => team?.id != null && favorites.has(getTeamKey(game.league, team.id))
  );
};

export const getDateInCurrentUsersTimezone = (dateStr, serverTimezone) => {
  const nowAsStringInServerTimezone = new Date().toLocaleString('en-US', { timeZone: serverTimezone });
  const serverTimestamp = new Date(nowAsStringInServerTimezone).getTime();
  const userTimestamp = Date.now();
  const offset = userTimestamp - serverTimestamp;
  const adjustedTimestamp = new Date(dateStr).getTime() + offset;
  return new Date(adjustedTimestamp);
};
