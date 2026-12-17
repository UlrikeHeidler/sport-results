import { ALL_ADAPTERS } from './adapters';
import { createDemoServer } from './createDemoServer';
import { DEFAULT_SPEED, parseGames, parseSpeed } from './demoMode';

const readParam = name => {
  try {
    return new URLSearchParams(location.search).get(name);
  } catch {
    return null;
  }
};

const safeSessionStorage = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/** The games for this page load: `?games=nfl,nhl`, or every recorded game when not given. */
const enabledIds = parseGames(readParam('games'), ALL_ADAPTERS.map(adapter => adapter.id));
export const ENABLED_ADAPTERS = enabledIds
  ? enabledIds.map(id => ALL_ADAPTERS.find(adapter => adapter.id === id))
  : ALL_ADAPTERS;

/** The one demo backend of this page. The playback bar and popup talk to it directly. */
export const demoServer = createDemoServer({
  adapters: ENABLED_ADAPTERS,
  speed: parseSpeed(readParam('speed'), DEFAULT_SPEED),
  storage: safeSessionStorage(),
});

export const handleDemoRequest = (endpoint, options) => demoServer.handleRequest(endpoint, options);
