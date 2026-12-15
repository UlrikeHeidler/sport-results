import React, { useState } from 'react';
import './Settings.css';
import { SettingsIcon, CloseIcon } from './shared/Icons';
import { DEFAULT_SETTINGS } from '../config/constants';

/**
 * Selected-team tags, a search box and a checkbox list. Used for both hidden and favorite teams.
 * `labelFor(id)` resolves the tag text for ids that are not in the loaded team list.
 */
const TeamPicker = ({ availableTeams, selectedIds, onToggle, labelFor, searchPlaceholder, removeTitle }) => {
  const [searchFilter, setSearchFilter] = useState('');
  const query = searchFilter.toLowerCase();

  return (
    <>
      {selectedIds.length > 0 && (
        <div className="hidden-team-tags">
          {selectedIds.map(teamId => {
            const label = labelFor(teamId);
            return (
              <span key={teamId} className="hidden-team-tag">
                {label}
                <button
                  className="hidden-team-tag-remove"
                  onClick={() => onToggle(teamId)}
                  title={removeTitle(label)}
                >×</button>
              </span>
            );
          })}
        </div>
      )}
      <div className="search-filter">
        <input
          type="text"
          placeholder={searchPlaceholder}
          onChange={(e) => setSearchFilter(e.target.value)}
          className="search-input"
        />
      </div>
      <div className="hidden-teams-list">
        {availableTeams
          .filter(team =>
            query
              ? team.name.toLowerCase().includes(query) || team.league.toLowerCase().includes(query)
              : true
          )
          .map(team => (
            <label key={team.id} className="team-option">
              <input
                type="checkbox"
                checked={selectedIds.includes(team.id)}
                onChange={() => onToggle(team.id)}
              />
              <span>{team.name} ({team.league})</span>
            </label>
          ))
        }
      </div>
    </>
  );
};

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

  const favoriteTeams = localSettings.favoriteTeams ?? [];
  const favoriteTeamNames = localSettings.favoriteTeamNames ?? {};

  const toggleFavoriteTeam = (teamId) => {
    setLocalSettings(prev => {
      const current = prev.favoriteTeams ?? [];
      const names = { ...(prev.favoriteTeamNames ?? {}) };
      if (current.includes(teamId)) {
        delete names[teamId];
        return { ...prev, favoriteTeams: current.filter(id => id !== teamId), favoriteTeamNames: names };
      }
      const team = availableTeams.find(t => t.id === teamId);
      if (team) names[teamId] = `${team.name} (${team.league})`;
      return { ...prev, favoriteTeams: [...current, teamId], favoriteTeamNames: names };
    });
  };

  if (!isOpen) return null;

  return (
    <div className="settings-overlay">
      <div className="settings-modal">
        <div className="settings-header">
          <h2><SettingsIcon size={20} /> Settings</h2>
          <button className="close-button" onClick={onClose} title="Close settings" aria-label="Close settings"><CloseIcon /></button>
        </div>

        <div className="settings-content">
          {/* Refresh Interval */}
          <div className="setting-group">
            <h3>Refresh Interval</h3>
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
            <h3>Display</h3>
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
            <h3>OpenLigaDB</h3>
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

          {/* Favorite Teams */}
          <div className="setting-group">
            <h3>Favorite Teams</h3>
            <p className="setting-description">
              Games with a favorite team get a red star next to the pin
            </p>
            <TeamPicker
              availableTeams={availableTeams}
              selectedIds={favoriteTeams}
              onToggle={toggleFavoriteTeam}
              labelFor={teamId =>
                availableTeams.find(t => t.id === teamId)?.name ?? favoriteTeamNames[teamId] ?? teamId}
              searchPlaceholder="Search favorite teams..."
              removeTitle={label => `Remove ${label} from favorites`}
            />
          </div>

          {/* Hidden Teams */}
          <div className="setting-group">
            <h3>Hidden Teams</h3>
            <p className="setting-description">
              Select teams to hide from the results display
            </p>
            <TeamPicker
              availableTeams={availableTeams}
              selectedIds={localSettings.hiddenTeams}
              onToggle={toggleHiddenTeam}
              labelFor={teamId => availableTeams.find(t => t.id === teamId)?.name ?? teamId}
              searchPlaceholder="Search teams..."
              removeTitle={label => `Unhide ${label}`}
            />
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
         