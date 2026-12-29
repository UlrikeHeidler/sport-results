import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSettings, loadSettings, saveSettings } from './storage';

describe('settings storage', () => {
  beforeEach(() => {
    const values = new Map();
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: vi.fn(key => values.get(key) ?? null),
        setItem: vi.fn((key, value) => values.set(key, String(value))),
        removeItem: vi.fn(key => values.delete(key)),
        clear: vi.fn(() => values.clear()),
      },
    });
    document.cookie = 'sportsAppSettings=legacy; Max-Age=0; path=/';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads settings from localStorage rather than an older cookie value', () => {
    const settings = { darkMode: true };
    localStorage.setItem('sportsAppSettings', JSON.stringify(settings));
    document.cookie = 'sportsAppSettings=%7B%22darkMode%22%3Afalse%7D; path=/';

    expect(loadSettings()).toEqual(settings);
  });

  it('saves settings only to localStorage', () => {
    const settings = { refreshInterval: 60 };

    saveSettings(settings);

    expect(JSON.parse(localStorage.getItem('sportsAppSettings'))).toEqual(settings);
    expect(document.cookie).not.toContain('sportsAppSettings=');
  });

  it('returns null when no settings are stored', () => {
    expect(loadSettings()).toBeNull();
  });

  it('surfaces localStorage failures to the caller', () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Storage unavailable');
    });

    expect(() => saveSettings({ darkMode: true })).toThrow('Storage unavailable');
  });

  it('clears localStorage and the legacy settings cookie', () => {
    localStorage.setItem('sportsAppSettings', JSON.stringify({ darkMode: true }));
    document.cookie = 'sportsAppSettings=legacy; path=/';

    clearSettings();

    expect(localStorage.getItem('sportsAppSettings')).toBeNull();
    expect(document.cookie).not.toContain('sportsAppSettings=');
  });

  it('drops unknown keys and invalid values from stored settings', () => {
    localStorage.setItem('sportsAppSettings', JSON.stringify({
      darkMode: 'yes',
      selectedLeagues: { not: 'an array' },
      refreshInterval: 1,
      hiddenTeams: ['a', 1],
      rankedOnlyFilters: { ncaam: 'x' },
      injected: '<script>',
      colorCoding: false,
      selectedLeagues2: [],
    }));

    expect(loadSettings()).toEqual({ colorCoding: false });
  });

  it('loads the favorite-team-only preference only when it is a boolean', () => {
    localStorage.setItem('sportsAppSettings', JSON.stringify({
      showFavoriteTeamsOnly: true,
    }));
    expect(loadSettings()).toEqual({ showFavoriteTeamsOnly: true });

    localStorage.setItem('sportsAppSettings', JSON.stringify({
      showFavoriteTeamsOnly: 'true',
    }));
    expect(loadSettings()).toEqual({});
  });

  it('returns null for corrupt or non-object stored settings', () => {
    localStorage.setItem('sportsAppSettings', '{not json');
    expect(loadSettings()).toBeNull();
    localStorage.setItem('sportsAppSettings', '[1,2]');
    expect(loadSettings()).toBeNull();
  });
});
