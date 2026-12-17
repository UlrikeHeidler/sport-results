import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED } from './demoMode';

const DEFAULT_STORAGE_KEY = 'sportsDemoClock';

const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);

/** Reads the saved clock; anything tampered with or malformed is ignored rather than trusted. */
const readSaved = (storage, storageKey, minMs, maxMs) => {
  try {
    const parsed = JSON.parse(storage?.getItem(storageKey) ?? 'null');
    if (
      parsed &&
      typeof parsed === 'object' &&
      isFiniteNumber(parsed.anchorVirtual) &&
      isFiniteNumber(parsed.anchorReal) &&
      isFiniteNumber(parsed.speed) &&
      parsed.speed >= MIN_SPEED &&
      parsed.speed <= MAX_SPEED &&
      typeof parsed.paused === 'boolean' &&
      parsed.anchorVirtual >= minMs &&
      parsed.anchorVirtual <= maxMs
    ) {
      return parsed;
    }
  } catch {
    // Unreadable storage or JSON: start fresh.
  }
  return null;
};

/**
 * A virtual game clock. `getTime()` is milliseconds since the first play (negative before kickoff),
 * advancing `speed` times faster than real time until it reaches `maxMs`. The position survives a
 * page reload through `storage`, so a hot reload does not throw you back to the first quarter.
 */
export const createClock = ({
  minMs,
  maxMs,
  speed = DEFAULT_SPEED,
  now = Date.now,
  storage = null,
  storageKey = DEFAULT_STORAGE_KEY,
  resume = true,
}) => {
  const clamp = value => Math.min(maxMs, Math.max(minMs, value));
  const saved = resume ? readSaved(storage, storageKey, minMs, maxMs) : null;
  let state = saved ?? { anchorVirtual: minMs, anchorReal: now(), speed, paused: false };
  const listeners = new Set();

  const getTime = () => {
    if (state.paused) return state.anchorVirtual;
    return clamp(state.anchorVirtual + (now() - state.anchorReal) * state.speed);
  };

  const commit = next => {
    state = next;
    try {
      storage?.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Storage may be full or blocked; the clock still works for this page load.
    }
    listeners.forEach(listener => listener());
  };

  // Re-anchors at the current virtual time so speed or pause changes never make the time jump.
  const rebase = changes => commit({ ...state, anchorVirtual: getTime(), anchorReal: now(), ...changes });

  commit(state);

  return {
    getTime,
    getSpeed: () => state.speed,
    isPaused: () => state.paused,
    isFinished: () => getTime() >= maxMs,
    setSpeed: value => {
      if (!isFiniteNumber(value)) return;
      rebase({ speed: Math.min(MAX_SPEED, Math.max(MIN_SPEED, value)) });
    },
    pause: () => rebase({ paused: true }),
    resume: () => rebase({ paused: false }),
    seek: ms => {
      if (!isFiniteNumber(ms)) return;
      commit({ ...state, anchorVirtual: clamp(ms), anchorReal: now() });
    },
    subscribe: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};
