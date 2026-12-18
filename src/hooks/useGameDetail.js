import { useState, useEffect } from 'react';
import { isGameOngoing } from '../config/constants';
import { fetchGameSummary } from '../services/sportsApi';
import { isAbortError } from '../utils/errors';

/**
 * Fetches the ESPN summary endpoint for a game.
 * Fetches once for each scoreboard snapshot. The returned game and summary are
 * kept together so the detail pane never renders different update generations.
 */
export function useGameDetail(game, refreshKey, refreshInterval = 30) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState(null);
  const [refreshSequence, setRefreshSequence] = useState(0);

  const snapshotKey = game?.snapshotFetchedAt ?? JSON.stringify([
    game?.status,
    game?.homeTeam?.score,
    game?.awayTeam?.score,
    game?.situation
  ]);

  useEffect(() => {
    if (!isGameOngoing(game?.status)) return undefined;

    const configuredInterval = Math.max(5, Number(refreshInterval) || 30);
    const intervalSeconds = game?.league?.toLowerCase() === 'nhl' || game?.status?.period === 5
      ? 5
      : Math.min(configuredInterval, 15);
    const interval = setInterval(() => setRefreshSequence(sequence => sequence + 1), intervalSeconds * 1000);
    return () => clearInterval(interval);
  }, [game?.id, game?.status?.type, game?.status?.period, refreshInterval]);

  useEffect(() => {
    if (!game?.id || !game?.league) return;

    const controller = new AbortController();
    setLoading(true);
    setRequestError(null);

    fetchGameSummary(game.league, game.id, { signal: controller.signal })
      .then(data => {
        setSnapshot({ game, data });
        setLoading(false);
      })
      .catch(error => {
        if (!controller.signal.aborted && !isAbortError(error)) {
          setRequestError(error instanceof Error ? error.message : String(error));
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [game?.id, game?.league, snapshotKey, refreshKey, refreshSequence]);

  // A snapshot must exist to be "the same game": without one, a game that has no id and league
  // would match it by comparing undefined with undefined.
  const sameGame = snapshot !== null &&
    snapshot.game?.id === game?.id &&
    snapshot.game?.league === game?.league;

  return {
    data: sameGame ? snapshot.data : null,
    displayGame: sameGame ? snapshot.game : game,
    loading,
    error: sameGame ? null : requestError
  };
}
