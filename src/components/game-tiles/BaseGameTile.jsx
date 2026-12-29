import React, { useEffect, useState } from 'react';
import { formatGameTime, getStatusClass } from '../../services/gamePresentation';
import { getLeagueColors, isGameOngoing, isGameFinal } from '../../services/gameUtils';
import { fetchGameSummary } from '../../services/sportsApi';
import {
  formatHalftimeEstimate,
  isHalftimeEstimateApplicable,
  getHalftimeSecondsRemaining,
} from '../../services/halftimeEstimate';
import { AppError, ErrorSeverity, errorHandler } from '../../utils/errors';
import { TeamLogo, TeamName, TeamRanking } from '../shared/TeamInfo';
import EspnStandingsPopup from '../shared/EspnStandingsPopup';
import SeasonPhaseBadges from '../shared/SeasonPhaseBadges';
import { formatScore, isUnneededSeriesGame } from '../../utils/gameHelpers';
import {
  ESPN_STANDINGS_LEAGUES,
  OPENLIGADB_LEAGUES,
  OPENLIGADB_SHOWSCORRER_LEAGUES,
} from '../../config/constants';

const BaseGameTile = ({
  game,
  index,
  colorCoding = true,
  isDragDisabled = true,
  draggableId,
  renderAdditionalInfo: customRenderAdditionalInfo,
  renderScore: customRenderScore,
  gameTimeEstimate = null,
  gameTimeDetail = null,
  isDragging = false,
  isPinned = false,
  onTogglePin,
  isFavorite = false,
  isInDetailMode = false,
  powerPlayTeamId = null,
  onToggleDetailMode,
  onTeamClick
}) => {
  const [showStandings, setShowStandings] = useState(false);
  const [halftimeSummary, setHalftimeSummary] = useState(null);
  const [halftimeNow, setHalftimeNow] = useState(Date.now);
  const shouldEstimateHalftime = game?.status?.halftimeSecondsRemaining == null &&
    isHalftimeEstimateApplicable(game);
  const halftimeLeague = String(game?.league ?? '').toLowerCase();

  useEffect(() => {
    if (!shouldEstimateHalftime || !game?.id) return undefined;
    let active = true;
    let fetching = false;
    let controller = null;
    setHalftimeSummary(null);

    const refreshHalftimeSummary = async () => {
      if (fetching) return;
      fetching = true;
      controller = new AbortController();
      try {
        const summary = await fetchGameSummary(halftimeLeague, game.id, { signal: controller.signal });
        if (active) setHalftimeSummary(summary);
      } catch (error) {
        if (active && !controller.signal.aborted && !(error instanceof AppError)) {
          errorHandler.handleError(
            error instanceof Error ? error : new Error(String(error)),
            ErrorSeverity.LOW,
            { context: 'BaseGameTile halftime estimate', gameId: game.id }
          );
        }
      } finally {
        fetching = false;
      }
    };

    refreshHalftimeSummary();
    const interval = setInterval(() => {
      setHalftimeNow(Date.now());
      refreshHalftimeSummary();
    }, 30_000);
    return () => {
      active = false;
      clearInterval(interval);
      controller?.abort();
    };
  }, [game?.id, halftimeLeague, shouldEstimateHalftime]);

  const statusClass = getStatusClass(game.status || {});
  const timeDisplay = formatGameTime(game.date || new Date(), game.status || {}, game.league, game.seasonType);
  const halftimeEstimate = gameTimeEstimate || formatHalftimeEstimate(
    game.status?.halftimeSecondsRemaining
      ?? getHalftimeSecondsRemaining(game, halftimeSummary, halftimeNow),
    game
  );
  const leagueColors = getLeagueColors(game.league || 'nfl');
  const isUnneeded = isUnneededSeriesGame(game);
  const isMovedToBottom = isGameFinal(game.status || {}) || isUnneeded;
  
  // Only hand the league palette to CSS as custom properties; all painting
  // (border, background, dark mode) is decided in the stylesheet.
  const tileStyle = colorCoding ? {
    '--league-primary': leagueColors.primary,
    '--league-bg': leagueColors.background
  } : undefined;
  const isFootball = /football|fbs|fcs|ncaaf|nfl|cfb/i.test(game.league || game.sport || '');
  const isBasketball = /nba|ncaam|ncaaw/i.test(game.league || game.sport || '');
  const isHockey = /hockey|nhl/i.test(game.league || game.sport || '');
  const isOpenLigaDbGame = OPENLIGADB_LEAGUES.includes(String(game.league || '').toLowerCase());
  const hasOpenLigaDbScorers = OPENLIGADB_SHOWSCORRER_LEAGUES.includes(
    String(game.league || '').toLowerCase()
  );
  const standingsEnabled = Object.hasOwn(
    ESPN_STANDINGS_LEAGUES,
    String(game.league || '').toLowerCase()
  );
  const hideTeamNames = isOpenLigaDbGame;

  const renderTeamLogo = (team) => {
    const showTimeouts = isInDetailMode && (isFootball || isBasketball) && team?.logo &&
      Number.isInteger(team.timeoutsRemaining);
    if (!showTimeouts) return <TeamLogo team={team} league={game.league} />;

    const timeoutTotal = isFootball ? (team.timeoutTotal ?? 3) : team.timeoutTotal;
    return (
      <div className="team-logo-timeout-stack">
        <TeamLogo team={team} league={game.league} />
        <div
          className={`team-timeouts${isBasketball ? ' basketball-timeouts' : ''}`}
          role="img"
          aria-label={`${team.abbreviation} has ${team.timeoutsRemaining} of ${timeoutTotal} timeouts remaining`}
          title={`${team.timeoutsRemaining} timeouts remaining`}
        >
          {Array.from({ length: timeoutTotal }, (_, index) => (
            <span
              key={index}
              className={`timeout-circle${index < team.timeoutsRemaining ? ' available' : ' taken'}`}
              aria-hidden="true"
            />
          ))}
        </div>
      </div>
    );
  };

  // Render methods that can be overridden by sport-specific tiles

  const defaultRenderScore = (team, isHome) => (
    <div className="team-score">
      {formatScore(team, game.status)}
    </div>
  );

  const renderTeamScore = customRenderScore || defaultRenderScore;

  // Winner logic: only for completed games
  // Prefer the ESPN winner flag (handles PSO where scores are tied)
  let winner = null;
  if (game.status && game.status.completed) {
    if (game.homeTeam?.winner) winner = 'home';
    else if (game.awayTeam?.winner) winner = 'away';
    else {
      const homeScore = Number(game.homeTeam?.score ?? 0);
      const awayScore = Number(game.awayTeam?.score ?? 0);
      if (homeScore > awayScore) winner = 'home';
      else if (awayScore > homeScore) winner = 'away';
    }
  }

  const renderTeam = (team, isHome = false) => {
    const isWinner = winner && ((winner === 'home' && isHome) || (winner === 'away' && !isHome));
    const hasPowerPlay = powerPlayTeamId != null && String(powerPlayTeamId) === String(team?.id);
    const powerPlayMarker = hasPowerPlay && (
      <span
        className="power-play-marker"
        role="status"
        aria-label={`Power play for ${team?.displayName || team?.name || team?.abbreviation || ''}`}
        title={`Power play for ${team?.displayName || team?.name || team?.abbreviation || ''}`}
      >
        PP
      </span>
    );
    const teamLogo = hasPowerPlay ? (
      <div className="team-logo-pp-stack">
        {renderTeamLogo(team)}
        {powerPlayMarker}
      </div>
    ) : renderTeamLogo(team);
    // In the detail view the logo and name open the team's schedule popup.
    const teamLabel = team?.displayName || team?.name || team?.abbreviation || 'team';
    const clickable = isInDetailMode && typeof onTeamClick === 'function' && team?.id != null;
    const clickProps = clickable ? {
      role: 'button',
      tabIndex: 0,
      title: `Show ${teamLabel} schedule`,
      'aria-label': `Show ${teamLabel} schedule`,
      'aria-haspopup': 'dialog',
      onClick: (event) => { event.stopPropagation(); onTeamClick(team); },
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          onTeamClick(team);
        }
      },
    } : {};
    const teamInfo = (
      <div className={`team-info${isHome ? ' home' : ''}${clickable ? ' team-info--clickable' : ''}`} {...clickProps}>
        {isHome ? <TeamRanking team={team} /> : teamLogo}
        {!hideTeamNames && (
          <TeamName team={team} game={game} isHome={isHome} />
        )}
        {isHome ? teamLogo : <TeamRanking team={team} />}
      </div>
    );
    const score = renderTeamScore(team, isHome);
    return (
      <div className={`team${isWinner ? ' winner' : ''}`}>
        {isHome ? score : teamInfo}
        {isHome ? teamInfo : score}
      </div>
    );
  };

  const renderBroadcastInfo = () => {
    if (game.broadcast) {
      return (
        <div className="broadcast-info">
              {game.broadcast}
        </div>
      );
    }
    return null;
  }

  // Shown when either team is one of the user's favorites (chosen in Settings).
  const renderFavoriteStar = className => isFavorite && (
    <span
      className={`favorite-star ${className}`}
      role="img"
      aria-label="Favorite team"
      title="Favorite team"
    >
      <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">
        <polygon
          points="12,2.2 14.9,8.6 21.9,9.3 16.6,14 18.2,20.9 12,17.3 5.8,20.9 7.4,14 2.1,9.3 9.1,8.6"
          fill="#ff1f1f"
          stroke="#222"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );

  const renderPinButton = className => onTogglePin && (!isGameFinal(game.status) || isPinned) && (
    <button
      className={`pin-btn ${className}${isPinned ? ' pin-btn--active' : ''}`}
      onClick={(e) => { e.stopPropagation(); onTogglePin(); }}
      title={isPinned ? 'Unpin game' : 'Pin to top'}
      aria-pressed={isPinned}
    >
      📌
    </button>
  );
  
  const renderGameStatus = () => (
    <div className={`game-header ${game.id}`}>
      {/* The league pill and its badges (playoffs, round, ...) are one left-aligned, connected group. */}
      <span className="league-pills">
        {standingsEnabled ? (
          <button
            type="button"
            title={`View ${game.league} standings`}
            className="league-badge league-badge--interactive"
            style={colorCoding ? { backgroundColor: leagueColors.primary, color: 'white' } : {}}
            aria-haspopup="dialog"
            aria-label={`View ${game.league} standings`}
            onClick={event => {
              event.stopPropagation();
              setShowStandings(true);
            }}
          >
            {game.league}
          </button>
        ) : (
          <span title={game.id} className="league-badge" style={colorCoding ? {
            backgroundColor: leagueColors.primary,
            color: 'white'
          } : {}}>
            {game.league}
          </span>
        )}
        <SeasonPhaseBadges game={game} color={leagueColors.primary} />
        {isUnneeded && (
          <span
            className="season-phase-badge"
            title="The series is already decided, so this game will not be played"
            style={{ '--badge-color': leagueColors.primary }}
          >NOT NEEDED</span>
        )}
      </span>
      {!isGameFinal(game.status) && renderBroadcastInfo()}
      {onToggleDetailMode && (
        <button
          className={`detail-btn${isInDetailMode ? ' detail-btn--active' : ''}`}
          onClick={(e) => { e.stopPropagation(); onToggleDetailMode(); }}
          title={isInDetailMode ? 'Close detail view' : 'Open detail view'}
          aria-pressed={isInDetailMode}
        >
          🔎
        </button>
      )}
      {renderFavoriteStar('favorite-star--desktop')}
      {renderPinButton('pin-btn--desktop')}
    </div>
  );

  // Use custom renderer if provided, otherwise return null
  const renderAdditionalInfo = () => {
    return customRenderAdditionalInfo ? customRenderAdditionalInfo() : null;
  };

  // OT/SO label for completed games that ended in extra time
  const otLabel = (() => {
    if (!game.status?.completed) return null;
    const t = game.status?.type ?? '';
    const sd = (game.status?.shortDetail ?? '').toLowerCase();
    const alt = (game.status?.altDetail ?? '').toLowerCase();

    if (t === 'STATUS_FINAL_OT') return 'OT';
    if (t === 'STATUS_FINAL_SO') return 'SO';
    if (t === 'STATUS_FINAL_PEN') return 'Pen.';
    if (t === 'STATUS_FINAL_AET' || t === 'STATUS_FINAL_ET') return 'AET';

    // altDetail: ESPN sets this to "OT", "SO", "2OT" etc.
    if (alt) {
      if (alt === 'so' || alt === 'shootout') return 'SO';
      if (alt === 'pen' || alt === 'penalties') return 'Pen.';
      if (alt === 'aet') return 'AET';
      if (/^(\d*)ot$/.test(alt)) return alt.toUpperCase();
    }

    // shortDetail: "Final/OT", "Final/SO", "Final/2OT" etc.
    if (sd) {
      if (/\/so|shootout/.test(sd)) return 'SO';
      if (/\/pen|penalty/.test(sd)) return 'Pen.';
      if (/\/aet|after extra/.test(sd)) return 'AET';
      const otMatch = sd.match(/\/(\d*)ot/);
      if (otMatch) return otMatch[1] ? `${otMatch[1]}OT` : 'OT';
    }

    // Fallback: period number
    const period = game.status?.period;
    if (period) {
      if (game.league === 'NHL' && period > 3) return period === 4 ? 'OT' : `${period - 3}OT`;
      if ((game.league === 'NBA' || game.league === 'WNBA') && period > 4) return period === 5 ? 'OT' : `${period - 4}OT`;
    }
    return null;
  })();

  return (
    <div
      className={`game-tile ${statusClass} ${colorCoding ? 'color-coded' : ''} ${isMovedToBottom ? 'moved-to-bottom' : ''} ${isUnneeded ? 'series-not-needed' : ''} ${isDragDisabled ? 'drag-disabled' : ''}`}
      style={tileStyle}
    >
      {renderGameStatus()}

      <div className="teams">
        {renderTeam(game.awayTeam, false)}
        <div className="vs">
          {otLabel && <span className="ot-label">{otLabel}</span>}
          @
        </div>
        {renderTeam(game.homeTeam, true)}
        {renderFavoriteStar('favorite-star--mobile')}
        {renderPinButton('pin-btn--mobile')}
      </div>

      {/* Debug information removed: avoid noisy console output in render */}

      {(!isGameFinal(game.status) || game.status?.resultsPending) && (
        <div className="game-time">
          {halftimeEstimate || timeDisplay}
          {isInDetailMode && gameTimeDetail && (
            <span className="game-time-detail"> · {gameTimeDetail}</span>
          )}
        </div>
      )}

       {/* Render additional info — shown for live/final games */}
      {game.status &&
        (!isOpenLigaDbGame || (hasOpenLigaDbScorers && game.goals?.length > 0)) &&
        !game.status.resultsPending &&
        (isGameOngoing(game.status) || isGameFinal(game.status)) &&
        customRenderAdditionalInfo &&
        !(isInDetailMode && isHockey) && (
        <div className="additional-info-wrapper">
          {customRenderAdditionalInfo()}
        </div>
      )}

      {showStandings && (
        <EspnStandingsPopup game={game} onClose={() => setShowStandings(false)} />
      )}
    </div>
  );
};

export default BaseGameTile;