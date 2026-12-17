/**
 * Demo mode: replays recorded ESPN responses so the app can be developed without a live game.
 *
 * It is a development tool only. Every entry point is guarded by `import.meta.env.DEV`, which Vite
 * replaces with `false` in production builds, so none of src/demo ends up in the deployed bundle.
 */

export const DEFAULT_SPEED = 30;
export const MIN_SPEED = 1;
export const MAX_SPEED = 600;
export const SPEED_PRESETS = [1, 10, 30, 60, 120, 300, 600];

/** Demo mode is on only for the exact value `?demo=true`; `TRUE`, `1`, `yes` or markup do nothing. */
export const isDemoSearch = search => {
  try {
    return new URLSearchParams(search).get('demo') === 'true';
  } catch {
    return false;
  }
};

/**
 * Playback speed (game seconds per real second) from a hostile-input-safe parse: anything that is
 * not a finite number becomes the default, and the rest is clamped to a sane range.
 */
export const parseSpeed = (raw, fallback = DEFAULT_SPEED) => {
  if (typeof raw !== 'string' || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, value));
};

const GAME_ID = /^[a-z0-9_]{1,24}$/;
const MAX_GAMES = 16;

/** True for a demo game id that is safe to put in a URL or a storage key. */
export const isGameId = value => typeof value === 'string' && GAME_ID.test(value);

/**
 * The games to run from `?games=nfl,nhl`: only ids that exist are kept (in the order given, no
 * repeats), so a hostile or stale value can never select something that is not registered.
 * Returns null when nothing valid was asked for, meaning "all games".
 */
export const parseGames = (raw, validIds) => {
  if (typeof raw !== 'string') return null;
  const wanted = [];
  for (const part of raw.slice(0, 500).split(',', MAX_GAMES)) {
    const id = part.trim().toLowerCase();
    if (isGameId(id) && validIds.includes(id) && !wanted.includes(id)) wanted.push(id);
  }
  return wanted.length > 0 ? wanted : null;
};

export const isDemoMode = () =>
  import.meta.env.DEV && typeof location !== 'undefined' && isDemoSearch(location.search);
