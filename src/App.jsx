import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';

// Development only: the header switch for demo mode (src/demo). `import.meta.env.DEV` is `false` in
// production builds, so this becomes `null` and the demo chunk is never emitted.
const DemoToggle = import.meta.env.DEV ? lazy(() => import('./demo/DemoToggle.jsx')) : null;

const LiveClock = () => {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="live-clock">{time.toLocaleTimeString()}</span>;
};
import { useRef } from 'react';
import ErrorBoundary from './components/ErrorBoundary';
import ActiveGameLayout from './components/layout/ActiveGameLayout';
import DateNavigation from './components/layout/DateNavigation';
import LeagueSelector from './components/LeagueSelector';
import Settings from './components/Settings';
import IncrementalUpdatesMonitor from './components/IncrementalUpdatesMonitor';
import Toast from './components/Toast';
import InfoModal from './components/InfoModal';
import { useIncrementalUpdates } from './hooks/useIncrementalUpdates';
import { useSettings } from './hooks/useSettings';
import { useUIState } from './hooks/useUIState';
import { useGameFiltering } from './hooks/useGameFiltering';
import { useDetailMode } from './hooks/useDetailMode';
import { getDateInputValue } from './services/sportsApi';
import { extractTeams } from './services/gameUtils';
import { AVAILABLE_LEAGUES, OPENLIGADB_LEAGUES } from './config/constants';
import {
  ChartIcon, InfoIcon, SettingsIcon,
  MinusIcon, PlusIcon, ResetIcon, CloseIcon
} from './components/shared/Icons';

function App() {
  // Custom hooks for state management
  const {
    settings,
    openLigaDbEnabled,
    handleOpenLigaDbEnabledChange,
    handleSettingsChange,
    handleLeagueToggle,
    handleClearSettings
  } = useSettings();
  const isDemoMode = import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get('demo') === 'true';
  const refreshInterval = isDemoMode ? 1 : settings.refreshInterval;
  const {
    headerExpanded,
    setHeaderExpanded,
    showSettings,
    setShowSettings,
    showIncrementalMonitor,
    setShowIncrementalMonitor,
    showInfo,
    setShowInfo,
    toasts,
    addToast,
    removeToast
  } = useUIState();

  // Game data state
  const [availableTeams, setAvailableTeams] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() => getDateInputValue());

  useEffect(() => {
    const showTodayOnMobile = () => {
      if (window.innerWidth <= 480) setSelectedDate(getDateInputValue());
    };

    showTodayOnMobile();
    window.addEventListener('resize', showTodayOnMobile);
    return () => window.removeEventListener('resize', showTodayOnMobile);
  }, []);

  // Pinned games — session-only, keyed by `${league}-${id}`
  const [pinnedIds, setPinnedIds] = useState(() => new Set());
  const togglePin = useCallback((gameKey) => {
    setPinnedIds(prev => {
      const next = new Set(prev);
      if (next.has(gameKey)) next.delete(gameKey);
      else next.add(gameKey);
      return next;
    });
  }, []);

  // Detail mode
  const { activeDetailKeys, toggleDetailMode, isInDetailMode } = useDetailMode();


  // Incremental updates hook
  const {
    games: incrementalGames,
    loading: incrementalLoading,
    error: incrementalError,
    failedLeagues = [],
    lastUpdated: incrementalLastUpdated,
    forceRefresh: incrementalForceRefresh,
    updateStats,
    recentChanges,
    changeSummary,
    liveGamesCount,
    liveGames,
    updateFrequency
  } = useIncrementalUpdates(
    settings.selectedLeagues,
    refreshInterval,
    true,
    selectedDate,
  );

  // Zoom state (scale factor). Persist in localStorage so user's zoom survives reloads
  const ZOOM_KEY = 'sportsAppZoom';
  const [scale, setScale] = useState(() => {
    try {
      const v = localStorage.getItem(ZOOM_KEY);
      return v ? Number(v) : 1;
    } catch (e) {
      return 1;
    }
  });
  const wrapperRef = useRef(null);
  const [transformOrigin, setTransformOrigin] = useState('top center');
  // For pinch handling
  const pinchRef = useRef({ active: false, startDist: 0, startScale: 1 });

  useEffect(() => {
    try { localStorage.setItem(ZOOM_KEY, String(scale)); } catch (e) { /* ignore */ }
    try { document.documentElement.style.setProperty('--app-scale', String(scale)); } catch (e) { /* ignore */ }
  }, [scale]);

  // Touch handlers for pinch-to-zoom
  const onTouchStart = useCallback((e) => {
    if (e.touches && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { active: true, startDist: Math.hypot(dx, dy), startScale: scale };
    }
  }, [scale]);

  const onTouchMove = useCallback((e) => {
    if (pinchRef.current.active && e.touches && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / (pinchRef.current.startDist || dist || 1);
      let newScale = pinchRef.current.startScale * ratio;
      // clamp
      newScale = Math.max(0.5, Math.min(2.0, newScale));
      setScale(newScale);
      e.preventDefault();
    }
  }, []);

  const onTouchEnd = useCallback((e) => {
    if (pinchRef.current.active) {
      pinchRef.current.active = false;
    }
  }, []);

  // Zoom helpers (buttons/keyboard)
  const zoomStep = 0.05;
  const clamp = (v) => Math.max(0.5, Math.min(2.0, v));
  const zoomIn = useCallback(() => setScale(s => clamp(Number((s + zoomStep).toFixed(2)))), []);
  const zoomOut = useCallback(() => setScale(s => clamp(Number((s - zoomStep).toFixed(2)))), []);
  const resetZoom = useCallback(() => setScale(1), []);

  // Keyboard shortcuts and wheel (trackpad pinch) support
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key === '+' || e.key === '=' ) { // '=' also for '+' without shift in some keyboards
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      }
    };

    const onWheel = (e) => {
      // when user pinches on trackpad in many browsers, ctrlKey is true
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const delta = -e.deltaY; // positive to zoom in
      const factor = delta > 0 ? 1 + zoomStep : 1 - zoomStep;
      setScale(s => clamp(Number((s * factor).toFixed(2))));
    };

    window.addEventListener('keydown', onKey, { passive: false });
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
  }, [zoomIn, zoomOut, resetZoom]);

  // Dynamic transform origin for better UX across sizes
  useEffect(() => {
    const updateOrigin = () => {
      const w = window.innerWidth || 1024;
      // On small screens, keep origin centered to keep header aligned; on wide screens, use left top
      setTransformOrigin(w < 768 ? 'top center' : 'top left');
    };
    updateOrigin();
    window.addEventListener('resize', updateOrigin);
    return () => window.removeEventListener('resize', updateOrigin);
  }, []);

  // Records fetched via detail pane, keyed by gameKey, used to enrich main-tile display
  const [recordsOverlay, setRecordsOverlay] = useState({});

  const handleRecordsUpdate = useCallback((gameKey, homeRecord, awayRecord) => {
    setRecordsOverlay(prev => ({ ...prev, [gameKey]: { homeRecord, awayRecord } }));
  }, []);

  // Bulk-replace the selected leagues array (used by LeagueSelector sport-group toggle)
  const handleSelectLeagues = useCallback((newLeagues) => {
    handleSettingsChange({ ...settings, selectedLeagues: newLeagues });
  }, [settings, handleSettingsChange]);

  const handleRankedOnlyFilterChange = useCallback((filterKey, enabled) => {
    handleSettingsChange({
      ...settings,
      rankedOnlyFilters: {
        ...settings.rankedOnlyFilters,
        [filterKey]: enabled
      }
    });
  }, [settings, handleSettingsChange]);

  // A league that fails while the others load is reported without blanking the page.
  const failedLeaguesKey = failedLeagues.join(',');
  useEffect(() => {
    if (!failedLeaguesKey) return;
    addToast(`Could not load ${failedLeaguesKey.toUpperCase().split(',').join(', ')}`, 'error', 8000);
  }, [failedLeaguesKey, addToast]);

  // Game filtering and sorting
  const { filteredGames } = useGameFiltering({
    games: incrementalGames,
    selectedLeagues: settings.selectedLeagues,
    hiddenTeams: settings.hiddenTeams,
    pinnedIds,
    showYesterdayResults: settings.showYesterdayResults,
    rankedOnlyFilters: settings.rankedOnlyFilters,
    selectedDate,
  });

  // Extract teams when games change
  useEffect(() => {
    if (Object.keys(incrementalGames).length > 0) {
      const teams = extractTeams(incrementalGames);
      setAvailableTeams(teams);
    }
  }, [incrementalGames]);

  // Enhanced settings change handler with toast notification
  const handleSettingsChangeWithToast = useCallback((newSettings) => {
    handleSettingsChange(newSettings);
    try { 
      addToast('Settings saved'); 
    } catch (e) { 
      /* ignore */ 
    }
  }, [handleSettingsChange, addToast]);

  // Enhanced clear settings handler with toast notification
  const handleClearSettingsWithToast = useCallback(() => {
    handleClearSettings();
    addToast('Cleared saved settings');
  }, [handleClearSettings, addToast]);

  return (
    <ErrorBoundary
      message="The sports results application encountered an unexpected error. Please refresh the page to try again."
      onError={(error, errorInfo) => {
        console.error('App-level error:', error, errorInfo);
        // Could send to error reporting service here
      }}
    >
      <div
        className="App"
        ref={wrapperRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
      <header className={`header${headerExpanded ? ' expanded' : ''}`}> 
        {!headerExpanded && (
          <div className="header-content-minimized">
            <div className="header-minimized"></div>
            <div className="header-clock-center"><LiveClock /></div>
            <div
              className="header-menu-icon"
              role="button"
              tabIndex={0}
              aria-label="Open header"
              title="Open header"
              onClick={() => setHeaderExpanded(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setHeaderExpanded(true);
                }
              }}
            >
              <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="28" height="28" draggable="false" />
            </div>
            <div className="minimized-controls" onClick={(e) => e.stopPropagation()}>
              <DateNavigation
                selectedDate={selectedDate}
                todayDate={getDateInputValue()}
                onSelectedDateChange={setSelectedDate}
              />
              <label
                className="yesterday-toggle"
                title={settings.showYesterdayResults ? "Hide yesterday's results" : "Show yesterday's results"}
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={settings.showYesterdayResults}
                  onChange={() => handleSettingsChange({ ...settings, showYesterdayResults: !settings.showYesterdayResults })}
                />
                <span className="yesterday-toggle-track">
                  <span className="yesterday-toggle-thumb" />
                </span>
                <span className="yesterday-toggle-label">Yesterday?</span>
              </label>
              <button
                type="button"
                className={`favorite-view-toggle${settings.showFavoriteTeamsOnly ? ' favorite-view-toggle-on' : ''}`}
                role="switch"
                aria-checked={settings.showFavoriteTeamsOnly === true}
                title={settings.showFavoriteTeamsOnly ? 'Show all games' : 'Show favorite-team games'}
                onClick={event => {
                  event.stopPropagation();
                  handleSettingsChange({
                    ...settings,
                    showFavoriteTeamsOnly: !settings.showFavoriteTeamsOnly,
                  });
                }}
              >
                <span className="favorite-view-toggle-track"><span className="favorite-view-toggle-thumb" /></span>
                <span className="favorite-view-toggle-label">Favorites</span>
              </button>
              {DemoToggle && <Suspense fallback={null}><DemoToggle /></Suspense>}
              <button className="min-info-btn" onClick={(e) => { e.stopPropagation(); setShowInfo(true); }} title="About & License" aria-label="About & License"><InfoIcon size={16} /></button>
              <div className="zoom-pill zoom-pill-compact">
                <button className="min-zoom-btn" onClick={(e) => { e.stopPropagation(); zoomOut(); }} title="Zoom out" aria-label="Zoom out"><MinusIcon size={14} /></button>
                <div className="min-zoom-display" title={`Zoom: ${Math.round(scale * 100)}%`}>{Math.round(scale * 100)}%</div>
                <button className="min-zoom-btn" onClick={(e) => { e.stopPropagation(); zoomIn(); }} title="Zoom in" aria-label="Zoom in"><PlusIcon size={14} /></button>
              </div>
            </div>
          </div>
          
        )}
        {headerExpanded && (
          <div className="header-expanded">
            <button className="header-close-button" onClick={() => setHeaderExpanded(false)} title="Close header" aria-label="Close header"><CloseIcon size={18} /></button>
            <div className="container">
              <div className="header-content">
                <div className="header-text">
                  <h1 className="header-title">
                    <img className="header-title-icon" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" draggable="false" />
                    <span>Live Sports Results</span>
                  </h1>
                  {incrementalLastUpdated && (
                    <div className="last-updated">
                      Last updated: {incrementalLastUpdated.toLocaleTimeString()}
                      <span className="refresh-interval">
                        ({updateFrequency})
                      </span>
                    </div>
                  )}
                </div>
                <div className="header-controls">
                  <LeagueSelector
                    selectedLeagues={settings.selectedLeagues}
                    onLeagueToggle={handleLeagueToggle}
                    onSelectLeagues={handleSelectLeagues}
                    availableLeagues={AVAILABLE_LEAGUES.filter(
                      league => !OPENLIGADB_LEAGUES.includes(league) || openLigaDbEnabled
                    )}
                    rankedOnlyFilters={settings.rankedOnlyFilters}
                    onRankedOnlyFilterChange={handleRankedOnlyFilterChange}
                  />
                </div>
                <div className="header-buttons">
                  {/* Zoom controls and percentage display */}
                  <div className="zoom-pill">
                    <button className="zoom-btn" onClick={zoomOut} title="Zoom out" aria-label="Zoom out"><MinusIcon /></button>
                    <div className="zoom-display" title={`Zoom: ${Math.round(scale * 100)}%`}>{Math.round(scale * 100)}%</div>
                    <button className="zoom-btn" onClick={zoomIn} title="Zoom in" aria-label="Zoom in"><PlusIcon /></button>
                    <button className="zoom-reset" onClick={resetZoom} title="Reset zoom" aria-label="Reset zoom"><ResetIcon /></button>
                  </div>
                  <button
                    className="monitor-button"
                    onClick={() => setShowIncrementalMonitor(true)}
                    title="Incremental Updates Monitor"
                    aria-label="Incremental Updates Monitor"
                  >
                    <ChartIcon />
                  </button>
                  <button
                    className="info-button"
                    onClick={() => setShowInfo(true)}
                    title="About & License"
                    aria-label="About & License"
                  >
                    <InfoIcon />
                  </button>
                  <button
                    className="settings-button"
                    onClick={() => setShowSettings(true)}
                    title="Settings"
                    aria-label="Settings"
                  >
                    <SettingsIcon />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      <ActiveGameLayout
        filteredGames={filteredGames}
        settings={{ ...settings, refreshInterval }}
        loading={incrementalLoading}
        error={incrementalError}
        updateFrequency={updateFrequency}
        liveGamesCount={liveGamesCount}
        liveGames={liveGames}
        onForceRefresh={incrementalForceRefresh}
        recordsOverlay={recordsOverlay}
        pinnedIds={pinnedIds}
        activeDetailKeys={activeDetailKeys}
        togglePin={togglePin}
        isInDetailMode={isInDetailMode}
        toggleDetailMode={toggleDetailMode}
        onRecordsUpdate={handleRecordsUpdate}
      />

      <Settings
        settings={settings}
        onSettingsChange={handleSettingsChangeWithToast}
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        availableTeams={availableTeams}
        onClearStorage={handleClearSettingsWithToast}
        openLigaDbEnabled={openLigaDbEnabled}
        onOpenLigaDbEnabledChange={handleOpenLigaDbEnabledChange}
      />

      <InfoModal
        isOpen={showInfo}
        onClose={() => setShowInfo(false)}
      />
      
      <Toast toasts={toasts} onRemove={removeToast} />

      <IncrementalUpdatesMonitor
        isVisible={showIncrementalMonitor}
        onClose={() => setShowIncrementalMonitor(false)}
        changeSummary={changeSummary}
        updateStats={updateStats}
        updateFrequency={updateFrequency}
        liveGamesCount={liveGamesCount}
        recentChanges={recentChanges}
      />
      </div>
    </ErrorBoundary>
  );
}

export default App;