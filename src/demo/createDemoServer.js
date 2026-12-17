import { ApiError } from '../utils/errors';
import { createClock } from './clock';
import { DEFAULT_SPEED, isGameId } from './demoMode';

const ESPN_HOST = 'site.api.espn.com';
const MAX_ADAPTERS = 16;

const REQUIRED_FUNCTIONS = ['buildScoreboard', 'buildSummary', 'describe'];
const REQUIRED_STRINGS = ['id', 'league', 'label', 'eventId', 'scoreboardPath', 'summaryPath'];

/** Fails loudly at startup when an adapter is incomplete, instead of mid-game in the UI. */
export const validateAdapter = adapter => {
  if (!adapter || typeof adapter !== 'object') throw new TypeError('Demo adapter must be an object.');
  for (const key of REQUIRED_STRINGS) {
    if (typeof adapter[key] !== 'string' || adapter[key] === '') throw new TypeError(`Demo adapter needs a "${key}" string.`);
  }
  if (!isGameId(adapter.id)) throw new TypeError(`Demo adapter id "${adapter.id}" is not a safe id.`);
  for (const key of REQUIRED_FUNCTIONS) {
    if (typeof adapter[key] !== 'function') throw new TypeError(`Demo adapter "${adapter.id}" needs a ${key}() function.`);
  }
  if (!Number.isFinite(adapter.endMs) || adapter.endMs <= 0) throw new TypeError(`Demo adapter "${adapter.id}" needs endMs > 0.`);
  if (!Number.isFinite(adapter.pregameMs) || adapter.pregameMs < 0) throw new TypeError(`Demo adapter "${adapter.id}" needs pregameMs >= 0.`);
  const markers = adapter.markers;
  if (!markers || !Array.isArray(markers.periods) || !Array.isArray(markers.groups)) {
    throw new TypeError(`Demo adapter "${adapter.id}" needs markers { periods, groups }.`);
  }
  return adapter;
};

const todayKey = () => {
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
};

const notRecorded = (endpoint, reason) =>
  new ApiError(`Demo mode has no recorded response (${reason}).`, 404, endpoint);

/**
 * The demo "backend": answers ESPN requests from recorded games, one adapter per game.
 *
 * Every game has its own clock (an NFL game and a soccer match are different lengths, and you may
 * want to look at one while another is somewhere else), while play/pause and speed are shared so
 * all games move together. It fails closed: anything that is not a recorded endpoint is an error,
 * never a real request.
 */
export const createDemoServer = ({
  adapters,
  speed = DEFAULT_SPEED,
  storage = null,
  now = Date.now,
  kickoffDate = new Date().toISOString(),
}) => {
  if (!Array.isArray(adapters) || adapters.length === 0 || adapters.length > MAX_ADAPTERS) {
    throw new TypeError('Demo server needs between 1 and 16 adapters.');
  }
  const seen = new Set();
  const routes = new Map();
  for (const adapter of adapters) {
    validateAdapter(adapter);
    if (seen.has(adapter.id)) throw new TypeError(`Duplicate demo game id "${adapter.id}".`);
    seen.add(adapter.id);
    for (const path of [adapter.scoreboardPath, adapter.summaryPath]) {
      if (routes.has(path)) throw new TypeError(`Two demo games answer the same path ${path}.`);
    }
    routes.set(adapter.scoreboardPath, { adapter, kind: 'scoreboard' });
    routes.set(adapter.summaryPath, { adapter, kind: 'summary' });
  }

  const clocks = new Map(adapters.map(adapter => [adapter.id, createClock({
    minMs: -adapter.pregameMs,
    maxMs: adapter.endMs,
    speed,
    now,
    storage,
    storageKey: `sportsDemoClock:${adapter.id}`,
  })]));
  const allClocks = [...clocks.values()];

  const handleRequest = async (endpoint, { signal } = {}) => {
    if (signal?.aborted) throw signal.reason || new DOMException('The request was aborted.', 'AbortError');

    let url;
    try {
      url = new URL(endpoint);
    } catch {
      throw notRecorded(String(endpoint).slice(0, 200), 'invalid URL');
    }
    if (url.protocol !== 'https:' || url.hostname !== ESPN_HOST) {
      throw notRecorded(url.origin, 'host is not recorded');
    }

    const route = routes.get(url.pathname);
    if (!route) throw notRecorded(url.pathname, 'endpoint is not recorded');
    const { adapter, kind } = route;
    const ms = clocks.get(adapter.id).getTime();
    const context = { kickoffDate };

    if (kind === 'scoreboard') {
      const dates = url.searchParams.get('dates');
      const board = adapter.buildScoreboard(ms, context);
      // Each game belongs to today only; every other day's scoreboard is empty.
      if (dates && dates !== todayKey()) board.events = [];
      return board;
    }
    if (url.searchParams.get('event') !== adapter.eventId) throw notRecorded(url.pathname, 'unknown event');
    return adapter.buildSummary(ms, context);
  };

  return {
    adapters,
    getAdapter: id => adapters.find(adapter => adapter.id === id),
    getClock: id => clocks.get(id),
    handleRequest,
    // Shared controls: all games advance at one speed and pause together.
    getSpeed: () => allClocks[0].getSpeed(),
    setSpeed: value => allClocks.forEach(clock => clock.setSpeed(value)),
    pause: () => allClocks.forEach(clock => clock.pause()),
    resume: () => allClocks.forEach(clock => clock.resume()),
    isPaused: () => allClocks.every(clock => clock.isPaused()),
    subscribe: listener => {
      const unsubscribers = allClocks.map(clock => clock.subscribe(listener));
      return () => unsubscribers.forEach(unsubscribe => unsubscribe());
    },
  };
};
