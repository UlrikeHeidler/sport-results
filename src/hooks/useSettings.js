/**
 * Custom hook for managing application settings
 * Handles loading, saving, and updating user preferences
 */

import { useState, useEffect, useCallback } from 'react';
import { loadSettings, saveSettings, clearSettings } from '../utils/storage';
import { DEFAULT_SETTINGS, OPENLIGADB_LEAGUES } from '../config/constants';
import { isOpenLigaDbEnabled, setOpenLigaDbEnabled } from '../services/openLigaDbApi';

export const useSettings = () => {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [openLigaDbEnabled, setOpenLigaDbEnabledState] = useState(isOpenLigaDbEnabled);

  // Load settings from localStorage on mount
  useEffect(() => {
    try {
      const saved = loadSettings();
      if (saved) {
        setSettings(prev => ({
          ...prev,
          ...saved,
          selectedLeagues: openLigaDbEnabled
            ? saved.selectedLeagues ?? prev.selectedLeagues
            : (saved.selectedLeagues ?? prev.selectedLeagues).filter(
              league => !OPENLIGADB_LEAGUES.includes(league.toLowerCase())
            )
        }));
        if (saved.darkMode && typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-theme', 'dark');
        }
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  }, [openLigaDbEnabled]);

  // Handle settings changes
  const handleSettingsChange = useCallback((newSettings) => {
    setSettings(newSettings);
    try {
      saveSettings(newSettings);
    } catch (e) {
      console.error('Failed to persist settings:', e);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', newSettings.darkMode ? 'dark' : 'light');
    }
  }, []);

  // Handle league toggle
  const handleLeagueToggle = useCallback((league) => {
    if (OPENLIGADB_LEAGUES.includes(league.toLowerCase()) && !openLigaDbEnabled) return;
    const newLeagues = settings.selectedLeagues.includes(league)
      ? settings.selectedLeagues.filter(l => l !== league)
      : [...settings.selectedLeagues, league];
    
    handleSettingsChange({
      ...settings,
      selectedLeagues: newLeagues
    });
  }, [settings, handleSettingsChange, openLigaDbEnabled]);

  const handleOpenLigaDbEnabledChange = useCallback((nextEnabled) => {
    setOpenLigaDbEnabled(nextEnabled);
    setOpenLigaDbEnabledState(Boolean(nextEnabled));
    if (!nextEnabled && settings.selectedLeagues.some(league =>
      OPENLIGADB_LEAGUES.includes(league.toLowerCase())
    )) {
      handleSettingsChange({
        ...settings,
        selectedLeagues: settings.selectedLeagues.filter(
          league => !OPENLIGADB_LEAGUES.includes(league.toLowerCase())
        )
      });
    }
  }, [settings, handleSettingsChange]);

  // Clear all settings
  const handleClearSettings = useCallback(() => {
    try {
      clearSettings();
    } catch (error) {
      console.error('Failed to clear persisted settings:', error);
    }
    setSettings(DEFAULT_SETTINGS);
    setOpenLigaDbEnabled(false);
    setOpenLigaDbEnabledState(false);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  }, []);

  return {
    settings,
    openLigaDbEnabled,
    handleOpenLigaDbEnabledChange,
    handleSettingsChange,
    handleLeagueToggle,
    handleClearSettings
  };
};