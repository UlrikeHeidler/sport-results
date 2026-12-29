import React, { useMemo, useState } from 'react';
import './Settings.css';
import { SettingsIcon, CloseIcon } from './shared/Icons';
import { DEFAULT_SETTINGS } from '../config/constants';
import { normalizeTeamKey } from '../utils/teamKeys';
import { useTeamDirectory } from '../hooks/useTeamDirectory';
import { mergeTeamLists, searchTeams } from '../services/teamDirectory';

const MAX_SEARCH_RESULTS = 100;
const MAX_SEARCH_LENGTH = 80;

/**
 * Selected-team tags, a search box and a checkbox list. Used for both hidden and favorite teams.
 * Without a search the list shows the teams in today's games; a search covers every supported team.
 * `labelFor(id)` resolves the tag text for ids that are not in the loaded team list.
 */
const TeamPicker = ({
  todayTeams, allTeams, directory, onSearchStart,
  selectedIds, onToggle, labelFor, searchPlaceholder, removeTitle
}) => {
  const [searchFilter, setSearchFilter] = useState('');
  const selectedKeys = new Set(selectedIds.map(normalizeTeamKey));
  const query = searchFilter.trim();
  const { matches, total } = query
    ? searchTeams(allTeams, query, MAX_SEARCH_RESULTS)
    : { matches: todayTeams, total: todayTeams.length };
  const failed = query ? directory.failedLeagues : [];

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
          value={searchFilter}
          maxLength={MAX_SEARCH_LENGTH}
          onChange={(e) => {
            const text = e.target.value.slice(0, MAX_SEARCH_LENGTH);
            setSearchFilter(text);
            if (text.trim()) onSearchStart();
          }}
          className="search-input"
        />
      </div>
      <p className="team-search-status" role="status">
        {!query && "Showing teams in today's games. Type to search all supported leagues."}
        {query && directory.loading && 'Loading all teams…'}
        {query && !directory.loading && matches.length === 0 && 'No teams found.'}
        {query && matches.length > 0 && total > matches.length && `Showing ${matches.length} of ${total} teams: keep typing to narrow it down.`}
        {failed.length > 0 && !directory.loading && (
          <>
            {' '}Could not load the team list for {failed.map(league => league.toUpperCase()).join(', ')}.{' '}
            <button type="button" className="team-search-retry" onClick={directory.reload}>Try again</button>
          </>
        )}
      </p>
      <div className="hidden-teams-list">
        {matches.map(team => (
          <label key={team.id} className="team-option">
            <input
              type="checkbox"
              checked={selectedKeys.has(normalizeTeamKey(team.id))}
              onChange={() => onToggle(team.id)}
            />
            <span>{team.name} ({team.league})</span>
          </label>
        ))}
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
  // The full team list is only requested once the user starts a search.
  const [searchRequested, setSearchRequested] = useState(false);
  const favoriteTeams = localSettings.favoriteTeams ?? [];
  const favoriteTeamNames = localSettings.favoriteTeamNames ?? {};
  const hasUnresolvedSelection = [
    ...localSettings.hiddenTeams,
    ...favoriteTeams.filter(teamId => !favoriteTeamNames[teamId]),
  ].some(teamId => !availableTeams.some(team =>
    normalizeTeamKey(team.id) === normalizeTeamKey(teamId)
  ));
  const directory = useTeamDirectory(isOpen && (searchRequested || hasUnresolvedSelection));
  const allTeams = useMemo(
    () => mergeTeamLists(availableTeams, directory.teams),
    [availableTeams, directory.teams]
  );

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
      hiddenTeams: prev.hiddenTeams.some(id => normalizeTeamKey(id) === normalizeTeamKey(teamId))
        ? prev.hiddenTeams.filter(id => normalizeTeamKey(id) !== normalizeTeamKey(teamId))
        : [...prev.hiddenTeams, teamId]
    }));
  };

  const sameTeam = (a, b) => normalizeTeamKey(a) === normalizeTeamKey(b);
  const findTeam = teamId => allTeams.find(team => sameTeam(team.id, teamId));

  const toggleFavoriteTeam = (teamId) => {
    setLocalSettings(prev => {
      const current = prev.favoriteTeams ?? [];
      const names = Object.fromEntries(
        Object.entries(prev.favoriteTeamNames ?? {}).filter(([id]) => !sameTeam(id, teamId))
      );
      if (current.some(id => sameTeam(id, teamId))) {
        return { ...prev, favoriteTeams: current.filter(id => !sameTeam(id, teamId)), favoriteTeamNames: names };
      }
      const team = findTeam(teamId);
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
                checked={localSettings.showFavoriteTeamsOnly === true}
                onChange={() => toggleSetting('showFavoriteTeamsOnly')}
              />
              <span>Show only games with favorite teams</span>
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
                checked={localSettings.showYesterdayResults !== false}
                onChange={() => setLocalSettings(prev => ({
                  ...prev,
                  showYesterdayResults: prev.showYesterdayResults === false
                }))}
              />
              <span>Show yesterday's results</span>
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
              todayTeams={availableTeams}
              allTeams={allTeams}
              directory={directory}
              onSearchStart={() => setSearchRequested(true)}
              selectedIds={favoriteTeams}
              onToggle={toggleFavoriteTeam}
              labelFor={teamId =>
                findTeam(teamId)?.name ?? favoriteTeamNames[teamId] ?? teamId}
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
              todayTeams={availableTeams}
              allTeams={allTeams}
              directory={directory}
              onSearchStart={() => setSearchRequested(true)}
              selectedIds={localSettings.hiddenTeams}
              onToggle={toggleHiddenTeam}
              labelFor={teamId => findTeam(teamId)?.name ?? teamId}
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
         