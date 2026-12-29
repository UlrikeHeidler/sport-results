/**
 * Custom hook for filtering and sorting games
 * Handles complex game filtering logic and sorting modes
 */

import { useMemo } from 'react';
import { isGameOngoing, isGameFinal, RANKED_GAME_FILTERS } from '../config/constants';
import { isUnneededSeriesGame } from '../utils/gameHelpers';
import { getTeamKey, toTeamKeySet } from '../utils/teamKeys';

const isRankedTeam = team => {
  if (team?.ranking == null || team.ranking === '') return false;
  const ranking = Number(team.ranking);
  return Number.isInteger(ranking) && ranking >= 1 && ranking <= 25;
};

const isRankedGame = game =>
  isRankedTeam(game.homeTeam) || isRankedTeam(game.awayTeam);

const getLocalDateInputValue = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isYesterdayGame = (game) => {
  if (!game.status?.completed) return false;
  const d = game.date instanceof Date ? game.date : new Date(game.date);
  if (isNaN(d)) return false;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
};

export const useGameFiltering = ({
  games,
  selectedLeagues,
  hiddenTeams,
  pinnedIds = null,
  showYesterdayResults = true,
  rankedOnlyFilters = {},
  selectedDate,
}) => {
  const filteredAndSortedGames = useMemo(() => {
    const allGames = [];
    const todayDate = getLocalDateInputValue();
    const isHistoricalDate = selectedDate && selectedDate !== todayDate;

    // Combine all games from selected leagues
    const seenGameKeys = new Set();
    new Set(selectedLeagues).forEach(league => {
      (games[league] ?? []).forEach(game => {
        const key = `${league}:${game.id}`;
        if (seenGameKeys.has(key)) return;
        seenGameKeys.add(key);
        allGames.push(game);
      });
    });

    // Filter out hidden teams and optionally yesterday's results
    const hiddenKeys = toTeamKeySet(hiddenTeams);
    const visibleGames = allGames.filter(game => {
      const homeTeamHidden = hiddenKeys.has(getTeamKey(game.league, game.homeTeam.id));
      const awayTeamHidden = hiddenKeys.has(getTeamKey(game.league, game.awayTeam.id));
      if (homeTeamHidden || awayTeamHidden) return false;
      if (isHistoricalDate) {
        const gameDate = game.date instanceof Date ? game.date : new Date(game.date);
        if (!Number.isFinite(gameDate.getTime()) || getLocalDateInputValue(gameDate) !== selectedDate) {
          return false;
        }
      }
      const showingToday = !selectedDate || selectedDate === getLocalDateInputValue();
      if (!showYesterdayResults && showingToday && isYesterdayGame(game)) return false;
      const rankedFilter = Object.entries(RANKED_GAME_FILTERS).find(([, filter]) =>
        filter.leagues.includes(game.league)
      );
      if (rankedFilter && rankedOnlyFilters[rankedFilter[0]] && !isRankedGame(game)) return false;
      return true;
    });

    let finalGames = [];

    // Sort: pinned first (0), then ongoing (1), scheduled (2), final (3), unneeded series games (4)
    finalGames = visibleGames.sort((a, b) => {
      const keyOf = (g) => `${g.league}-${g.id}`;
      const isPinned = (g) => pinnedIds && pinnedIds.has(keyOf(g));

      const getGameCategory = (game) => {
        if (isPinned(game)) return 0;
        if (isUnneededSeriesGame(game)) return 4;
        if (isGameOngoing(game.status)) return 1;
        if (isGameFinal(game.status)) return 3;
        return 2;
      };

      const aCat = getGameCategory(a);
      const bCat = getGameCategory(b);

      if (aCat !== bCat) return aCat - bCat;

      // Within same category, sort by start time
      return new Date(a.date) - new Date(b.date);
    });
    
    return finalGames;
  }, [games, selectedLeagues, hiddenTeams, pinnedIds, showYesterdayResults, rankedOnlyFilters, selectedDate]);

  // Get live games count
  const liveGamesCount = useMemo(() => {
    let count = 0;
    Object.values(games).forEach(leagueGames => {
      count += leagueGames.filter(game => isGameOngoing(game.status)).length;
    });
    return count;
  }, [games]);

  return {
    filteredGames: filteredAndSortedGames,
    liveGamesCount
  };
};