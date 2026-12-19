import React, { useEffect, useRef, useState } from 'react';
import BaseGameTile from './BaseGameTile';
import { formatScore } from '../../utils/gameHelpers';
import { fetchGameSummary } from '../../services/sportsApi';
import { buildWinProbabilityHistory, mergeWinProbHistory, MAX_WIN_PROB_ENTRIES } from '../../services/winProbability';
import { isGameOngoing } from '../../config/constants';
import { AppError, ErrorSeverity, errorHandler } from '../../utils/errors';
import './GameTiles.basketball.css';

// Module-level store: survives component unmount/remount (e.g. opening detail view)
// Map<gameId, { entries: WinProbEntry[], lastPlayId: string|null, seeded: boolean }>
// `seeded` is true once the game's full history was loaded from the summary endpoint.
const winProbStore = new Map();

const BasketballGameTile = (props) => {
  const { game } = props;
  // A game without an id has no slot in the store: it neither reads nor writes one, so games that
  // lack an id can never see each other's history.
  const gameId = game?.id;
  const storeKey = gameId === undefined || gameId === null || gameId === '' ? null : gameId;

  // Read initial history from the persistent store so remounts don't lose data
  const [winProbHistory, setWinProbHistory] = useState(
    () => (storeKey === null ? undefined : winProbStore.get(storeKey)?.entries) ?? []
  );
  const lastPlayIdRef = useRef((storeKey === null ? undefined : winProbStore.get(storeKey)?.lastPlayId) ?? null);

  // Load the full history once per game. Without it the graph only covers the time since the app
  // was opened, which looks flat for a game that is already well underway.
  const league = (game?.league || 'nba').toLowerCase();
  const isLive = isGameOngoing(game?.status);
  useEffect(() => {
    if (!gameId || !isLive || winProbStore.get(gameId)?.seeded) return undefined;
    const controller = new AbortController();
    fetchGameSummary(league, gameId, { signal: controller.signal })
      .then((summary) => {
        const seeded = buildWinProbabilityHistory(summary, league);
        const current = winProbStore.get(gameId) ?? { entries: [], lastPlayId: null };
        // Keep whatever was collected live, and mark seeded even when the payload had no history.
        const merged = mergeWinProbHistory(seeded, current.entries);
        winProbStore.set(gameId, { ...current, entries: merged, seeded: true });
        setWinProbHistory(merged);
      })
      .catch((error) => {
        // Aborts are expected on unmount; API failures are already reported by fetchGameSummary.
        // The graph keeps accumulating live data, so a failure only costs the earlier history.
        if (controller.signal.aborted || error instanceof AppError) return;
        errorHandler.handleError(
          error instanceof Error ? error : new Error(String(error)),
          ErrorSeverity.LOW,
          { context: 'BasketballGameTile win probability history', gameId }
        );
      });
    return () => controller.abort();
  }, [gameId, league, isLive]);

  // Accumulate win probability history as the game progresses
  useEffect(() => {
    const prob = game?.situation?.lastPlay?.probability;
    const playId = game?.situation?.lastPlay?.id;
    if (!prob || !playId) return;
    if (lastPlayIdRef.current === playId) return;
    lastPlayIdRef.current = playId;
    const entry = {
      playId: String(playId),
      time: game?.situation?.time ?? null,
      home: (prob?.homeWinPercentage != null) ? (prob.homeWinPercentage * 100) : null,
      away: (prob?.awayWinPercentage != null) ? (prob.awayWinPercentage * 100) : null
    };
    setWinProbHistory(prev => {
      // The loaded history may already contain this play
      if (prev.some(existing => existing.playId === entry.playId)) return prev;
      const next = [...prev, entry].slice(-MAX_WIN_PROB_ENTRIES);
      if (storeKey !== null) {
        winProbStore.set(storeKey, { ...(winProbStore.get(storeKey) ?? {}), entries: next, lastPlayId: playId });
      }
      return next;
    });
  }, [game?.situation?.lastPlay?.id]);

  // Render SVG win probability graph
  // Render SVG win probability differential graph
  // Render SVG win probability differential graph (full width, x-axis = game time)
  const renderWinProbGraph = () => {
    if (!winProbHistory.length) return null;
    // Responsive width: fill parent
    const width = 420; // fallback, will use 100% style
    const height = 56; // total graph height, labels included
    const pad = 6;
    const padTop = 4;
    // Room under the plot for the time labels, so they do not sit on the tick marks or the border.
    const labelRow = 13;
    const plotHeight = height - padTop - labelRow;
    // Use the already-available time in seconds for x-axis scaling
  const timesSec = winProbHistory.map((d, i) => typeof d.time === 'number' ? d.time : i * 24);
  const minTime = 0; // Always start at 0 (game start)
  const maxTime = Math.max(...timesSec); // Current game time
    // X scale: 0 (left) = minTime, width-pad*2 (right) = maxTime
    const xForTime = (sec) => {
      if (maxTime === minTime) return pad;
      return pad + ((sec - minTime) * (width - 2 * pad)) / (maxTime - minTime);
    };
    const centerY = padTop + plotHeight / 2;
    // Points for the differential line
    const points = winProbHistory.map((d, i) => {
      const sec = timesSec[i];
      const x = xForTime(sec);
      const diff = ((d.home ?? 50) / 100) - 0.5;
      const y = centerY - diff * plotHeight;
      return `${x},${y}`;
    }).join(' ');
    // Area for home favored (above center)
    const areaHome = winProbHistory.map((d, i) => {
      const sec = timesSec[i];
      const x = xForTime(sec);
      const diff = ((d.home ?? 50) / 100) - 0.5;
      const y = centerY - Math.max(0, diff) * plotHeight;
      return `${x},${y}`;
    }).join(' ');
    // Area for away favored (below center)
    const areaAway = winProbHistory.map((d, i) => {
      const sec = timesSec[i];
      const x = xForTime(sec);
      const diff = ((d.home ?? 50) / 100) - 0.5;
      const y = centerY - Math.min(0, diff) * plotHeight;
      return `${x},${y}`;
    }).join(' ');
    // X-axis ticks: show first, middle, last, format seconds as MM'
    // Show tick labels based on tickInterval
    const formatSeconds = (s) => {
      if (typeof s !== 'number' || isNaN(s)) return '';
      const m = Math.floor(s / 60);
      //const sec = Math.floor(s % 60);
      //return `${m}:${sec.toString().padStart(2, '0')}`;
      return `${m}'`;
    };
    const tickLabels = [];
    const tickInterval = 240; // 4 minutes
    const start = 0;
    const end = maxTime;
    for (let t = start; t <= end; t += tickInterval) {
      tickLabels.push({
        x: xForTime(t),
        label: formatSeconds(t)
      });
    }
    // Always show a last tick at the current time, unless it is within two minutes of the previous one
    // (their labels would overlap, e.g. "24'" and "25'").
    const lastTickTime = tickLabels.length ? (tickLabels.length - 1) * tickInterval : -Infinity;
    if (tickLabels.length === 0 || (end - lastTickTime >= 120 && tickLabels[tickLabels.length-1].label !== formatSeconds(end))) {
      tickLabels.push({
        x: xForTime(end),
        label: formatSeconds(end)
      });
    }
    return (
      <div className="win-prob-graph" style={{ margin: '0', width: '100%', position: 'relative' }}>
        {/* <div style={{ fontSize: '0.8rem', marginBottom: 2 }} title="The x-axis shows game time (clock at each play/event)">Win Probability Differential <span style={{fontSize:'0.7em',color:'#888'}}>(x-axis: game time at each play)</span></div> */}
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} className="win-prob-svg" style={{ width: '100%' }} preserveAspectRatio="none">
          {/* Fill area above center for home favored */}
          <polygon points={`${areaHome} ${xForTime(timesSec[timesSec.length-1])},${centerY} ${xForTime(timesSec[0])},${centerY}`}
            className="win-prob-area-home" opacity="0.6" />
          {/* Fill area below center for away favored */}
          <polygon points={`${areaAway} ${xForTime(timesSec[timesSec.length-1])},${centerY} ${xForTime(timesSec[0])},${centerY}`}
            className="win-prob-area-away" opacity="0.6" />
          {/* Differential line */}
          <polyline points={points} fill="none" className="win-prob-line" strokeWidth="2" />
          {/* Center axis (50/50) */}
          <line x1={pad} y1={centerY} x2={width-pad} y2={centerY} className="win-prob-axis" strokeWidth="1" strokeDasharray="2,2" />
          {/* The time labels below are enough; no tick marks. */}
        </svg>
        {/* Labels are HTML, not SVG <text>: the SVG is stretched to the tile width (preserveAspectRatio="none"),
            which would stretch the glyphs too. */}
        {tickLabels.map((tick, i) => (
          <span
            key={i}
            className={`win-prob-tick${i === 0 ? ' first' : i === tickLabels.length - 1 ? ' last' : ''}`}
            style={{ left: `${(tick.x / width) * 100}%` }}
          >
            {tick.label}
          </span>
        ))}
        {/* <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', marginTop: 2 }}>
          <span style={{ color: '#667eea' }}>Home Favored</span>
          <span style={{ color: '#d32f2f' }}>Away Favored</span>
        </div> */ }
      </div>
    );
  };

  // Basketball-specific additional info renderer
  const renderAdditionalInfo = () => {
    // console.log(game.id, 'Rendering basketball additional info with situation:', game.situation);
    if (!game.situation) return null;
    return (
      <div className="basketball-info">
        {renderWinProbGraph()}
        {/* {game.situation.lastPlay && game.situation.lastPlay?.text && (
          <div className="last-play">
            Last Play: {game.situation.lastPlay?.text}
          </div>
        )} */}
      </div>
    );
  };

  // Custom score display to show quarter points if available
  const renderScore = (team, isHome) => {
    const quarters = game.situation?.quarterScores?.[isHome ? 'home' : 'away'] || [];
    
    return (
      <div className="basketball-score">
        <div className="team-score">
          {formatScore(team, game.status)}
        </div>
      </div>
    );
  };

  // After all hooks (they must run on every render); there is nothing to show without a game.
  if (!game) return null;

  return (
    <BaseGameTile
      {...props}
      renderAdditionalInfo={renderAdditionalInfo}
      renderScore={renderScore}
    />
  );
};

export default BasketballGameTile;