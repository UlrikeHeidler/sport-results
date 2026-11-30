const SETTINGS_KEY = 'sportsAppSettings';

const isStringArray = (value) =>
  Array.isArray(value) && value.every(item => typeof item === 'string');

const isBoolean = (value) => typeof value === 'boolean';

// Per-key validators for persisted settings. Unknown keys and invalid values are dropped
// so tampered or corrupt localStorage data can never reach the app state.
const SETTING_VALIDATORS = {
  refreshInterval: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 5 && v <= 3600,
  selectedLeagues: isStringArray,
  hiddenTeams: isStringArray,
  favoriteTeams: isStringArray,
  favoriteTeamNames: (v) =>
    v !== null && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(item => typeof item === 'string'),
  colorCoding: isBoolean,
  showTeamForm: isBoolean,
  darkMode: isBoolean,
  showYesterdayResults: isBoolean,
  rankedOnlyFilters: (v) =>
    v !== null && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(isBoolean),
};

export const sanitizeSettings = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const clean = {};
  for (const [key, isValid] of Object.entries(SETTING_VALIDATORS)) {
    if (Object.hasOwn(value, key) && isValid(value[key])) clean[key] = value[key];
  }
  return clean;
};

export const loadSettings = () => {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (!raw) return null;
  try {
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return null;
  }
};

export const saveSettings = (settings) => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
};

export const clearSettings = () => {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } finally {
    if (typeof document !== 'undefined') {
      document.cookie = `${SETTINGS_KEY}=; Max-Age=0; path=/; SameSite=Lax`;
    }
  }
};

export default {
  loadSettings,
  sanitizeSettings,
  saveSettings,
  clearSettings
};
