import React, { useState } from 'react';
import './Settings.css';
import { DEFAULT_SETTINGS } from '../config/constants';

const Settings = ({
  settings,
  onSettingsChange,
  isOpen,
  onClose,
  availableTeams,
  onClearStorage,
  openLigaDbEnabled,
  onOpenLigaDbEnabledChange
}) => {
  const [localSettings, setLocalSettings] = useState(settings);

  // Sync localSettings with settings prop when it changes
  React.useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);
  const [searchFilter, setSearchFilter] = useState('');

  const toggleSetting = (settingName) => {
    setLocalSettings(prev => ({
      ...prev,
      [settingName]: !prev[settingName]
    }));
  };

  const handleSave = () => {
    onSettingsChange(localSettings);
    onClose();
  };

  const handleReset = () => {
    setLocalSettings(DEFAULT_SETTINGS);
    onOpenLigaDbEnabledChange(false);
  };

  const handleClearStorage = () => {
    // Clear persisted settings via parent handler
    if (typeof onClearStorage === 'function') {
      onClearStorage();
    }

    // Reset UI to defaults and immediately persist the defaults
    setLocalSettings(DEFAULT_SETTINGS);
    if (typeof onSettingsChange === 'function') onSettingsChange(DEFAULT_SETTINGS);
  };

  const toggleHiddenTeam = (teamId) => {
    setLocalSettings(prev => ({
      ...prev,
      hiddenTeams: prev.hiddenTeams.includes(teamId)
        ? prev.hiddenTeams.filter(id => id !== teamId)
        : [...prev.hiddenTeams, teamId]
    }));
  };

  if (!isOpen) return null;

  return (
    <div className="settings-overlay">
      <div className="settings-modal">
        <div className="settings-header">
          <h2>⚙️ Settings</h2>
          <button className="close-button" onClick={onClose}>✕</button>
        </div>

        <div className="settings-content">
          {/* Refresh Interval */}
          <div className="setting-group">
            <h3>🔄 Refresh Interval</h3>
            <div className="refresh-options">
              {[10, 15, 30, 60].map(seconds => (
                <label key={seconds} className="refresh-option">
                  <input
                    type="radio"
                    name="refreshInterval"
                    value={seconds}
                    checked={localSettings.refreshInterval === seconds}
                    onChange={(e) => setLocalSettings(prev => ({
                      ...prev,
                      refreshInterval: parseInt(e.target.value)
                    }))}
                  />
                  <span>{seconds}s</span>
                </label>
              ))}
            </div>
          </div>

          {/* Display Options */}
          <div className="setting-group">
            <h3>🎨 Display Options</h3>
            <label className="display-option">
              <input
                type="checkbox"
                checked={localSettings.colorCoding}
                onChange={() => toggleSetting('colorCoding')}
              />
              <span>Enable color coding by league</span>
            </label>
            <label className="display-option">
              <input
                type="checkbox"
                checked={localSettings.darkMode}
                onChange={() => toggleSetting('darkMode')}
              />
              <span>Enable dark mode</span>
            </label>
            <label className="display-option">
              <input
                type="checkbox"
                checked={localSettings.showTeamForm}
                onChange={() => toggleSetting('showTeamForm')}
              />
              <span>Show team form indicators</span>
            </label>
          </div>

          <div className="setting-group">
            <h3>🏟️ OpenLigaDB</h3>
            <label className="display-option">
              <input
                type="checkbox"
                checked={openLigaDbEnabled}
                onChange={event => onOpenLigaDbEnabledChange(event.target.checked)}
              />
              <span>Enable OpenLigaDB data (3. Liga, DEL, DEL2)</span>
            </label>
            <p className="setting-description">
              This opt-in switch is saved in a cookie. Turning it off immediately disables requests and removes 3. Liga from the league selector.
            </p>
          </div>

          {/* Hidden Teams */}
          <div className="setting-group">
            <h3>👁️ Hidden Teams</h3>
            <p className="setting-description">
              Select teams to hide from the results display
            </p>
            {/* Hidden team tags */}
            {localSettings.hiddenTeams.length > 0 && (
              <div className="hidden-team-tags">
                {localSettings.hiddenTeams.map(teamId => {
                  const team = availableTeams.find(t => t.id === teamId);
                  const label = team ? team.name : teamId;
                  return (
                    <span key={teamId} className="hidden-team-tag">
                      {label}
                      <button
                        className="hidden-team-tag-remove"
                        onClick={() => toggleHiddenTeam(teamId)}
                        title={`Unhide ${label}`}
                      >×</button>
                    </span>
                  );
                })}
              </div>
            )}
            {/* Search Filter */}
            <div className="search-filter">
              <input
                type="text"
                placeholder="Search teams..."
                onChange={(e) => setSearchFilter(e.target.value)}
                className="search-input"
              />
            </div>
            <div className="hidden-teams-list">
              {availableTeams
                .filter(team => 
                  searchFilter
                    ? team.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
                      team.league.toLowerCase().includes(searchFilter.toLowerCase())
                    : true
                )
                .map(team => (
                  <label key={team.id} className="team-option">
                    <input
                      type="checkbox"
                      checked={localSettings.hiddenTeams.includes(team.id)}
                      onChange={() => toggleHiddenTeam(team.id)}
                    />
                    <span>{team.name} ({team.league})</span>
                  </label>
                ))
              }
            </div>
          </div>
        </div>

        <div className="settings-footer">
          <button className="reset-button" onClick={handleReset}>Reset to Defaults</button>
          <button className="clear-storage-button" onClick={handleClearStorage}>Clear Stored Settings</button>
          <button className="save-button" onClick={handleSave}>Save Settings</button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
         