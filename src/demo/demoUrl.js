import { isGameId } from './demoMode';

/**
 * Builds the URL that switches demo mode on or off. It starts from the current address, so the
 * origin, path, other query values and hash are kept, and only `demo`, `speed` and `games` change.
 * `games` is a list of demo game ids (see src/demo/adapters); unsafe ids are dropped.
 */
export const buildDemoUrl = (href, { enabled, speed, games } = {}) => {
  const url = new URL(href);
  url.searchParams.delete('demo');
  url.searchParams.delete('speed');
  url.searchParams.delete('games');
  if (enabled) {
    url.searchParams.set('demo', 'true');
    if (typeof speed === 'number' && Number.isFinite(speed)) url.searchParams.set('speed', String(speed));
    const ids = Array.isArray(games) ? games.filter(isGameId) : [];
    if (ids.length > 0) url.searchParams.set('games', ids.join(','));
  }
  return url.toString();
};
