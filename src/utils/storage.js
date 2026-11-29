const SETTINGS_KEY = 'sportsAppSettings';

export const loadSettings = () => {
  const raw = localStorage.getItem(SETTINGS_KEY);
  return raw ? JSON.parse(raw) : null;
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
  saveSettings,
  clearSettings
};
