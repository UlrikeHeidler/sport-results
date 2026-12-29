import { createRoot } from 'react-dom/client';
import DemoControls from './DemoControls';
import { ENABLED_ADAPTERS } from './demoServer';

const SETTINGS_KEY = 'sportsAppSettings';

/**
 * Replaces localStorage with an in-memory copy, so nothing the app saves in demo mode (settings,
 * favorites, caches) reaches your real browser storage, and nothing stored there leaks in.
 */
const installMemoryStorage = () => {
  const store = new Map([
    // A league can have multiple demo games; select each league only once.
    [SETTINGS_KEY, JSON.stringify({
      selectedLeagues: [...new Set(ENABLED_ADAPTERS.map(adapter => adapter.league))],
      refreshInterval: 5,
    })],
  ]);
  const memory = {
    getItem: key => (store.has(String(key)) ? store.get(String(key)) : null),
    setItem: (key, value) => { store.set(String(key), String(value)); },
    removeItem: key => { store.delete(String(key)); },
    clear: () => { store.clear(); },
    key: index => [...store.keys()][index] ?? null,
    get length() { return store.size; },
  };
  Object.defineProperty(window, 'localStorage', { value: memory, configurable: true });
};

export const installDemoMode = () => {
  installMemoryStorage();
  const host = document.createElement('div');
  host.id = 'demo-controls-root';
  document.body.appendChild(host);
  createRoot(host).render(<DemoControls />);
};
