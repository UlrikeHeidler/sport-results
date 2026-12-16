import { useCallback, useEffect, useState } from 'react';
import { loadTeamDirectory } from '../services/teamDirectory';
import { isAbortError } from '../utils/errors';

const INITIAL = { teams: [], failedLeagues: [], loading: false, loaded: false };

/**
 * Loads the team directory (all supported teams) once `enabled` turns true, and keeps the result.
 * `reload()` asks again, for example after a league failed to load.
 */
export const useTeamDirectory = (enabled) => {
  const [state, setState] = useState(INITIAL);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState(previous => (previous.loaded && attempt === 0 ? previous : { ...previous, loading: true }));

    loadTeamDirectory({ signal: controller.signal })
      .then(({ teams, failedLeagues }) => {
        if (!controller.signal.aborted) setState({ teams, failedLeagues, loading: false, loaded: true });
      })
      .catch(error => {
        if (isAbortError(error) || controller.signal.aborted) return;
        console.warn('Team directory could not be loaded:', error?.message ?? error);
        setState(previous => ({ ...previous, loading: false, loaded: true, failedLeagues: ['all'] }));
      });

    return () => controller.abort();
  }, [enabled, attempt]);

  const reload = useCallback(() => setAttempt(value => value + 1), []);
  return { ...state, reload };
};
