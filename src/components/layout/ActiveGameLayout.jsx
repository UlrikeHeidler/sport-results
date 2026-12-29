import React, { useState, useId, useRef, useEffect } from 'react';
import { DragDropContext, Droppable } from '@hello-pangea/dnd';
import GameTile from '../game-tiles/GameTileFactory';
import DetailPane from '../detail/DetailPane';
import { OPENLIGADB_LEAGUES, LEAGUE_INFO, hasDetailView } from '../../config/constants';
import { isFavoriteGame } from '../../services/gameUtils';
import './DateNavigation.css';

const GamesGrid = ({
  games,
  settings,
  recordsOverlay,
  pinnedIds,
  togglePin,
  isInDetailMode,
  toggleDetailMode
}) => (
  <DragDropContext>
    <Droppable droppableId="games">
      {(provided) => (
        <div
          {...provided.droppableProps}
          ref={provided.innerRef}
          className="games-grid"
        >
          {games.map((game, index) => {
            const gameKey = `${game.league}-${game.id}`;
            const overlay = recordsOverlay[gameKey];
            const enrichedGame = overlay ? {
              ...game,
              homeTeam: game.homeTeam
                ? { ...game.homeTeam, record: game.homeTeam.record ?? overlay.homeRecord }
                : game.homeTeam,
              awayTeam: game.awayTeam
                ? { ...game.awayTeam, record: game.awayTeam.record ?? overlay.awayRecord }
                : game.awayTeam,
            } : game;

            return (
              <GameTile
                key={gameKey}
                game={{ ...enrichedGame, refreshInterval: settings.refreshInterval }}
                index={index}
                colorCoding={settings.colorCoding}
                isDragDisabled={false}
                draggableId={gameKey}
                isPinned={pinnedIds.has(gameKey)}
                onTogglePin={() => togglePin(gameKey)}
                isFavorite={isFavoriteGame(game, settings.favoriteTeams)}
                isInDetailMode={isInDetailMode(gameKey)}
                onToggleDetailMode={OPENLIGADB_LEAGUES.includes(game.league.toLowerCase()) || !hasDetailView(game.league)
                  ? undefined
                  : () => toggleDetailMode(gameKey)}
              />
            );
          })}
          {provided.placeholder}
        </div>
      )}
    </Droppable>
  </DragDropContext>
);

const GameDetailPane = ({
  game,
  settings,
  pinnedIds,
  togglePin,
  toggleDetailMode,
  onRecordsUpdate
}) => {
  const gameKey = `${game.league}-${game.id}`;

  return (
    <DetailPane
      game={game}
      colorCoding={settings.colorCoding}
      isPinned={pinnedIds.has(gameKey)}
      onTogglePin={() => togglePin(gameKey)}
      isFavorite={isFavoriteGame(game, settings.favoriteTeams)}
      onClose={() => toggleDetailMode(gameKey)}
      refreshInterval={settings.refreshInterval}
      onRecordsUpdate={(homeRecord, awayRecord) =>
        onRecordsUpdate(gameKey, homeRecord, awayRecord)
      }
    />
  );
};

const NoGames = ({ selectedLeagues, inSplitPane = false }) => (
  <div className="no-games">
    {inSplitPane ? (
      <>
        <div className="no-games-icon">📋</div>
        <p>No other games</p>
      </>
    ) : selectedLeagues.length === 0 ? (
      <div>
        <div className="no-games-icon">🏟️</div>
        <h3>Select a league to view games</h3>
        <p>Choose from NFL, NHL, FCS, FBS, MLB, or Bundesliga above to see live scores and schedules.</p>
      </div>
    ) : (
      <div>
        <div className="no-games-icon">📅</div>
        <h3>No games scheduled</h3>
        <p>There are no games scheduled for the selected leagues on this date.</p>
      </div>
    )}
  </div>
);

const NoFavoriteGames = ({ hasFavorites }) => (
  <div className="no-games">
    <div className="no-games-icon">⭐</div>
    <h3>{hasFavorites ? 'No favorite-team games' : 'Choose favorite teams'}</h3>
    <p>
      {hasFavorites
        ? 'No games involving your favorite teams match the selected leagues and date.'
        : 'Add teams in Settings to see their games together here.'}
    </p>
  </div>
);

const GamesContent = ({
  filteredGames,
  settings,
  recordsOverlay,
  pinnedIds,
  activeDetailKeys,
  togglePin,
  isInDetailMode,
  toggleDetailMode,
  onRecordsUpdate
}) => {
  if (filteredGames.length === 0) {
    return <NoGames selectedLeagues={settings.selectedLeagues} />;
  }

  const detailGames = activeDetailKeys
    .map(key => filteredGames.find(game => `${game.league}-${game.id}` === key))
    .filter(Boolean);
  const gridGames = filteredGames.filter(
    game => !activeDetailKeys.includes(`${game.league}-${game.id}`)
  );
  const renderGrid = games => (
    <GamesGrid
      games={games}
      settings={settings}
      recordsOverlay={recordsOverlay}
      pinnedIds={pinnedIds}
      togglePin={togglePin}
      isInDetailMode={isInDetailMode}
      toggleDetailMode={toggleDetailMode}
    />
  );

  if (detailGames.length === 0) return renderGrid(filteredGames);

  return (
    <div className="split-layout">
      <div className="split-left">
        <GameDetailPane
          game={detailGames[0]}
          settings={settings}
          pinnedIds={pinnedIds}
          togglePin={togglePin}
          toggleDetailMode={toggleDetailMode}
          onRecordsUpdate={onRecordsUpdate}
        />
      </div>
      <div className="split-right">
        {detailGames.length >= 2 ? (
          <GameDetailPane
            game={detailGames[1]}
            settings={settings}
            pinnedIds={pinnedIds}
            togglePin={togglePin}
            toggleDetailMode={toggleDetailMode}
            onRecordsUpdate={onRecordsUpdate}
          />
        ) : (
          <div className="split-grid-pane">
            {gridGames.length > 0 ? renderGrid(gridGames) : (
              <NoGames selectedLeagues={settings.selectedLeagues} inSplitPane />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const getLeagueEmoji = (league) => {
  const key = typeof league === 'string' ? league.toLowerCase() : '';
  return Object.hasOwn(LEAGUE_INFO, key) ? LEAGUE_INFO[key].emoji : '🏆';
};

const LiveGamesIndicator = ({ liveGames, count }) => {
  const [open, setOpen] = useState(false);
  const popupId = useId();
  const rootRef = useRef(null);
  const games = Array.isArray(liveGames) ? liveGames : [];

  // On touch screens there is no mouse-leave: close when the user taps anywhere outside.
  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutside = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside);
    return () => document.removeEventListener('pointerdown', closeOnOutside);
  }, [open]);
  // Group by league, keeping the order in which each league first appears.
  const groupMap = new Map();
  games.forEach(game => {
    if (!groupMap.has(game.league)) groupMap.set(game.league, []);
    groupMap.get(game.league).push(game);
  });
  const groups = [...groupMap];

  return (
    <p
      ref={rootRef}
      className="live-games-info"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
    >
      <button
        type="button"
        className="live-games-trigger"
        aria-label="Show live games"
        aria-expanded={open}
        aria-controls={popupId}
        onClick={() => setOpen(value => !value)}
        onBlur={() => setOpen(false)}
      >
        🔴
      </button>{' '}
      {count} live game{count !== 1 ? 's' : ''} active
      {open && games.length > 0 && (
        <div id={popupId} className="live-games-popup" role="group" aria-label="Live games">
          {groups.map(([league, leagueGames]) => (
            <div key={league} className="live-games-group">
              <div className="live-games-league">{getLeagueEmoji(league)} {league}</div>
              <ul>
                {leagueGames.map(game => (
                  <li key={game.id}>
                    {game.awayTeam?.abbreviation} @ {game.homeTeam?.abbreviation}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </p>
  );
};

const ActiveGameLayout = ({
  filteredGames,
  settings,
  loading,
  error,
  updateFrequency,
  liveGamesCount,
  liveGames = [],
  onForceRefresh,
  recordsOverlay,
  pinnedIds,
  activeDetailKeys,
  togglePin,
  isInDetailMode,
  toggleDetailMode,
  onRecordsUpdate
}) => {
  const favoriteTeams = Array.isArray(settings.favoriteTeams) ? settings.favoriteTeams : [];
  const displayGames = settings.showFavoriteTeamsOnly === true
    ? filteredGames.filter(game => isFavoriteGame(game, favoriteTeams))
    : filteredGames;

  return (
  <main className="container">
    {loading && (
      <div className="loading">
        <div className="loading-spinner">⏳</div>
        Loading games...
      </div>
    )}

    {error && (
      <div className="error">
        <div className="error-icon">❌</div>
        {error}
        <button onClick={onForceRefresh} className="retry-button">
          Try Again
        </button>
      </div>
    )}

    {!error && (!loading || (
      displayGames.length > 0 &&
      settings.selectedLeagues.some(league =>
        OPENLIGADB_LEAGUES.includes(league.toLowerCase())
      )
    )) && (
      settings.showFavoriteTeamsOnly === true && displayGames.length === 0
        ? <NoFavoriteGames hasFavorites={favoriteTeams.length > 0} />
        : (
          <GamesContent
            filteredGames={displayGames}
            settings={settings}
            recordsOverlay={recordsOverlay}
            pinnedIds={pinnedIds}
            activeDetailKeys={activeDetailKeys}
            togglePin={togglePin}
            isInDetailMode={isInDetailMode}
            toggleDetailMode={toggleDetailMode}
            onRecordsUpdate={onRecordsUpdate}
          />
        )
    )}

    <div className="app-info">
      <div className="refresh-info">
        <p>🔄 Smart updates: {updateFrequency}</p>
        {liveGamesCount > 0 && (
          <LiveGamesIndicator liveGames={liveGames} count={liveGamesCount} />
        )}
      </div>
    </div>
  </main>
  );
};

export default ActiveGameLayout;
