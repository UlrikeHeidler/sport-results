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
 * The demo "backend": answers ESPN requests from recorded games, with one clock per game.
 *
 * Every game has its own clock (an NFL game and a soccer match are different lengths, and you may
 * want to look at one while another is somewhere else). Games in the same league share a scoreboard
 * route, whose response combines their events; summaries route by event id. Play/pause and speed are
 * shared so all games move together. It fails closed: anything not recorded is an error, never a
 * real request.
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
    for (const [path, kind] of [[adapter.scoreboardPath, 'scoreboard'], [adapter.summaryPath, 'summary']]) {
      const route = routes.get(path);
      if (route) {
        if (route.kind !== kind || route.adapters[0].league !== adapter.league) {
          throw new TypeError(`Conflicting demo routes use the same path ${path}.`);
        }
        route.adapters.push(adapter);
      } else {
        routes.set(path, { kind, adapters: [adapter] });
      }
    }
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
    const { adapters: routeAdapters, kind } = route;
    if (kind === 'scoreboard') {
      const dates = url.searchParams.get('dates');
      const boards = routeAdapters.map(adapter =>
        adapter.buildScoreboard(clocks.get(adapter.id).getTime(), {
          kickoffDate,
          speed: clocks.get(adapter.id).getSpeed(),
        }));
      const board = boards[0];
      board.events = boards.flatMap(item => item.events ?? []);
      // Each game belongs to today only; every other day's scoreboard is empty.
      if (dates && dates !== todayKey()) board.events = [];
      return board;
    }
    const eventId = url.searchParams.get('event');
    const adapter = routeAdapters.find(item => item.eventId === eventId);
    if (!adapter) throw notRecorded(url.pathname, 'unknown event');
    return adapter.buildSummary(clocks.get(adapter.id).getTime(), { kickoffDate });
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
