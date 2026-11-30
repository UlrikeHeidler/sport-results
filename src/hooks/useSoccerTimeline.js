import { useEffect, useState } from 'react';
import { fetchGameSummary } from '../services/sportsApi';
import { AppError, ErrorSeverity, errorHandler, isAbortError } from '../utils/errors';
import { OPENLIGADB_LEAGUES } from '../config/constants';

/**
 * Hook to fetch and filter timeline events for a soccer game
 * @param {string} league - League key (e.g. 'mls')
 * @param {string} eventId - ESPN event id
 * @param {string|number} snapshotKey - Scoreboard snapshot that triggers a refresh
 * @returns {Array} Array of timeline events: { minute, type, team, description }
 */
export function useSoccerTimeline(league, eventId, snapshotKey) {
  const [timeline, setTimeline] = useState([]);

  useEffect(() => {
    if (OPENLIGADB_LEAGUES.includes(league.toLowerCase())) {
      setTimeline([]);
      return undefined;
    }

    const controller = new AbortController();
    async function fetchTimeline() {
      try {
        const summary = await fetchGameSummary(league, eventId, {
          signal: controller.signal,
        });
        if (!summary || !summary.keyEvents) return;
        const events = summary.keyEvents
          .filter(play =>
            play.type && (
              play.type?.text?.toLowerCase().includes('goal') ||
              play.type?.text?.toLowerCase().includes('yellow') ||
              play.type?.text?.toLowerCase().includes('red') ||
              play.type?.text?.toLowerCase().includes('substitution')
            )
          )
          .map(play => ({
            minute: play.clock?.displayValue || play.period?.displayValue || '',
            type: play.type,
            team: play.team?.id || '',
            description: play.text || ''
          }));
        if (!controller.signal.aborted) setTimeline(events);
      } catch (error) {
        if (!controller.signal.aborted && !isAbortError(error)) {
          setTimeline([]);
          if (!(error instanceof AppError)) {
            errorHandler.handleError(
              error instanceof Error ? error : new Error(String(error)),
              ErrorSeverity.HIGH,
              { context: 'Soccer timeline summary', eventId },
            );
          }
        }
      }
    }

    fetchTimeline();

    return () => controller.abort();
  }, [league, eventId, snapshotKey]);

  return timeline;
}
