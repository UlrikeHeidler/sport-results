import React, { useMemo, useState, useCallback } from 'react';
import courtSvg from '../../../../public/basketball-court.svg';
import nbaCourtSvg from '../../../../public/nba-light.svg';
import ncaamCourtSvg from '../../../../public/ncaam-light.svg';
import ncaawCourtSvg from '../../../../public/ncaaw-light.svg';
import './BasketballCourt.css';

// ESPN NBA shot coordinates are relative to the attacking basket.
// Sentinel for free-throw / unknown positions.
const NBA_FREE_THROW_DISTANCE = 15;
const PERSPECTIVE_COURT_W = 722;
const PERSPECTIVE_COURT_TOP = 120;
const PERSPECTIVE_COURT_H = 130;
const SENTINEL = -214748340;
const MADE_SHOT_COLOR = '#3182ce';

const isValidCoord = (c) =>
  c?.x != null && c?.y != null && c.x !== SENTINEL && c.y !== SENTINEL;

const isFreeThrowPlay = play =>
  `${play.type?.text ?? ''} ${play.text ?? ''}`
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .includes('freethrow');

const isMadeShot = play => play.scoringPlay && play.scoreValue > 0;

const hasFreeThrowPosition = play =>
  isValidCoord(play.coordinate) && Number(play.coordinate.y) !== 0;

function getCourtMarkerKind(play) {
  const description = `${play.type?.text ?? ''} ${play.text ?? ''}`.toLowerCase();
  if (/\bblock(?:s|ed)?\b/.test(description)) return 'blocked';
  if (/\bfoul\b/.test(description)) return 'foul';
  if (play.shootingPlay || isFreeThrowPlay(play)) return 'shot';
  if (/\bturnover\b|\bsteals?\b/.test(description)) return 'turnover';
  return null;
}

function toPerspectiveSvg(x, y) {
  const lengthRatio = y / 94;
  const widthRatio = (50 - x) / 50;
  const perspective = 1 - 0.100015861546 * widthRatio;
  return {
    sx: (105.77 + 510.66 * lengthRatio - 36.12022752507 * widthRatio) / perspective,
    sy: (124.76 + 94.78213073439 * widthRatio) / perspective,
  };
}

function normalizeShotToSide(rawY, side) {
  if (side === 'left' && rawY > 47) return 94 - rawY;
  if (side === 'right' && rawY < 47) return 94 - rawY;
  return rawY;
}

function getSide(play, game) {
  if (!game) return null;
  const tid = String(play.team?.id ?? '');
  if (String(game.homeTeam?.id) === tid) return 'right';
  if (String(game.awayTeam?.id) === tid) return 'left';
  return null;
}

export const PERIOD_LABEL = (p) =>
  p > 4 ? (p === 5 ? 'OT' : `OT${p - 4}`) : `Q${p}`;

export function classifyPlay(play) {
  const t = (play.type?.text || '').toLowerCase();
  if (play.scoringPlay && play.scoreValue > 0) {
    if (t.includes('free throw')) return 'freethrow';
    if (play.scoreValue === 3 || t.includes('three') || t.includes('3-point')) return 'three';
    return 'two';
  }
  if (play.shootingPlay) return 'missed';
  if (t.includes('rebound')) return 'rebound';
  if (t.includes('foul')) return 'foul';
  if (t.includes('timeout')) return 'timeout';
  if (t.includes('turnover') || t.includes('steal')) return 'turnover';
  if (t.includes('substitution') || t === 'sub') return 'sub';
  return 'other';
}

function formatPlayType(play) {
  const type = play.type?.text ?? '—';
  return type.toLowerCase().replace(/[^a-z]/g, '').includes('freethrow')
    ? 'Free Throw'
    : type;
}

const PLAY_COLORS = {
  freethrow: '#68d391',
  three:     '#f6ad55',
  two:       '#63b3ed',
  missed:    '#718096',
  rebound:   '#76e4f7',
  foul:      '#fc8181',
  timeout:   '#b794f4',
  turnover:  '#fc8181',
  sub:       '#cbd5e0',
  other:     '#cbd5e0',
};

export function getPlayTeamLogo(play, game) {
  if (!game) return null;
  const tid = String(play.team?.id ?? '');
  if (tid) {
    if (String(game.homeTeam?.id) === tid) return game.homeTeam?.logo ?? null;
    if (String(game.awayTeam?.id) === tid) return game.awayTeam?.logo ?? null;
  }
  return null;
}

export function TeamLogo({ logo, size = 16 }) {
  return (
    <span className="bball-play-logo-slot" style={{ width: size, height: size }}>
      {logo && <img src={logo} alt="" className="bball-play-logo" style={{ width: size, height: size }} />}
    </span>
  );
}

// ── Shot markers ──────────────────────────────────────────────────────────────

function MadeMarker({ sx, sy, opacity, r = 9, onActivate, onDeactivate }) {
  return (
    <g
      className="made-shot-marker"
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
      onMouseEnter={onActivate}
      onMouseLeave={onDeactivate}
      onClick={onActivate}
    >
      <circle r={r} fill={MADE_SHOT_COLOR} stroke="rgba(0,0,0,0.3)" strokeWidth="0.8" />
      <circle r={r + 4} fill="transparent" />
    </g>
  );
}

function MissedMarker({ sx, sy, opacity, isBlocked, onActivate, onDeactivate }) {
  const s = 5;
  return (
    <g
      className={`missed-shot-marker${isBlocked ? ' blocked-shot-marker' : ''}`}
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
      onMouseEnter={onActivate}
      onMouseLeave={onDeactivate}
      onClick={onActivate}
    >
      <line x1={-s} y1={-s} x2={s} y2={s} stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" />
      <line x1={s} y1={-s} x2={-s} y2={s} stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" />
      <circle r={9} fill="transparent" />
    </g>
  );
}

function TurnoverMarker({ sx, sy, opacity, onActivate, onDeactivate }) {
  return (
    <g
      className="turnover-marker"
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
      onMouseEnter={onActivate}
      onMouseLeave={onDeactivate}
      onClick={onActivate}
    >
      <circle r="7" fill="none" stroke="#1a1a1a" strokeWidth="2" />
      <circle r="11" fill="transparent" />
    </g>
  );
}

function FoulMarker({ sx, sy, opacity, onActivate, onDeactivate }) {
  return (
    <g
      className="foul-marker"
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
      onMouseEnter={onActivate}
      onMouseLeave={onDeactivate}
      onClick={onActivate}
    >
      <circle r="7" fill="#e53e3e" stroke="rgba(0,0,0,0.3)" strokeWidth="0.8" />
      <circle r="11" fill="transparent" />
    </g>
  );
}

function CourtTooltip({ tooltip, game }) {
  const { play, pctX, pctY } = tooltip;
  const time = [PERIOD_LABEL(play.period?.number ?? 1), play.clock?.displayValue].filter(Boolean).join(' ');
  const logo = getPlayTeamLogo(play, game);

  const flipX = pctX > 0.65;
  const flipY = pctY > 0.6;
  const style = {
    left:   flipX ? 'auto' : `calc(${pctX * 100}% + 8px)`,
    right:  flipX ? `calc(${(1 - pctX) * 100}% + 8px)` : 'auto',
    top:    flipY ? 'auto' : `calc(${pctY * 100}% + 6px)`,
    bottom: flipY ? `calc(${(1 - pctY) * 100}% + 6px)` : 'auto',
  };

  return (
    <div className="court-tooltip" style={style}>
      <div className="court-tooltip-header">
        {logo && <img src={logo} className="court-tooltip-logo" alt="" />}
        {time && <span className="court-tooltip-time">{time}</span>}
      </div>
      <div className="court-tooltip-type">{play.type?.text ?? '—'}</div>
      {play.text && <div className="court-tooltip-desc">{play.text}</div>}
    </div>
  );
}

export function BasketballCourt({ plays = [], isLive, game }) {
  const [tooltip, setTooltip] = useState(null);
  const league = game?.league?.toLowerCase();
  const isCollegeBasketball = ['ncaam', 'ncaaw'].includes(league);
  const isNbaBasketball = league === 'nba';
  const isPerspectiveCourt = isCollegeBasketball || isNbaBasketball;
  const viewWidth = isPerspectiveCourt ? PERSPECTIVE_COURT_W : 940;
  const viewHeight = isPerspectiveCourt ? PERSPECTIVE_COURT_H : 500;
  const viewTop = isPerspectiveCourt ? PERSPECTIVE_COURT_TOP : 0;
  const backgroundSvg = {
    nba: nbaCourtSvg,
    ncaam: ncaamCourtSvg,
    ncaaw: ncaawCourtSvg,
  }[league] ?? courtSvg;

  // Pre-compute normalized SVG coordinates for every charted play.
  // Away team → left half; home team → right half.
  // NBA coordinates measure distance from the attacking basket.
  const markers = useMemo(() => {
    const chartedPlays = plays.filter(play => {
      const kind = getCourtMarkerKind(play);
      return kind && (isValidCoord(play.coordinate) || (kind === 'shot' && isFreeThrowPlay(play)));
    });
    const display = isLive ? chartedPlays.slice(-10) : chartedPlays;
    const n = display.length;
    return display.map((play, idx) => {
      const side = getSide(play, game);
      const kind = getCourtMarkerKind(play);
      const { x: rx, y: ry } = isValidCoord(play.coordinate)
        && (!isFreeThrowPlay(play) || hasFreeThrowPosition(play))
        ? play.coordinate
        : {
          x: 25,
          y: isNbaBasketball
            ? NBA_FREE_THROW_DISTANCE
            : side === 'right' ? 75 : 19,
        };
      const courtY = isNbaBasketball && side
        ? side === 'right' ? 94 - ry : ry
        : normalizeShotToSide(ry, side);
      const { sx, sy } = isPerspectiveCourt
        ? toPerspectiveSvg(rx, courtY)
        : {
          sx: (courtY / 94) * 940,
          sy: ((50 - rx) / 50) * 500,
        };
      return {
        play, sx, sy, kind,
        made: isMadeShot(play),
        alpha: isLive
          ? 0.35 + (idx / Math.max(n - 1, 1)) * 0.65
          : (play.scoringPlay ? 1 : 0.7),
      };
    });
  }, [plays, isLive, game, isPerspectiveCourt, isNbaBasketball]);

  const handleActivate = useCallback((sx, sy, play) => {
    setTooltip({
      play,
      pctX: sx / viewWidth,
      pctY: (sy - viewTop) / viewHeight,
    });
  }, [viewWidth, viewHeight, viewTop]);
  const handleDeactivate = useCallback(() => setTooltip(null), []);

  const shotMarkers = markers.filter(marker => !['foul', 'turnover'].includes(marker.kind));
  const madeCount = shotMarkers.filter(marker => marker.made).length;
  const totalCount = markers.length;

  const awayAbbr = game?.awayTeam?.abbreviation ?? 'Away';
  const homeAbbr = game?.homeTeam?.abbreviation ?? 'Home';

  return (
    <div className="bball-court-wrap">
      <div className="detail-section-title">
        {isLive ? 'Last 10 Plays' : 'Shot Chart'}
        {!isLive && shotMarkers.length > 0 && (
          <span className="bball-court-count">
            {madeCount}/{shotMarkers.length} FG ({Math.round((madeCount / shotMarkers.length) * 100)}%)
          </span>
        )}
      </div>
      <div
        className={`bball-court-container${isCollegeBasketball ? ' college-court' : ''}${isPerspectiveCourt ? ' perspective-court' : ''}`}
        onMouseLeave={handleDeactivate}
        style={isPerspectiveCourt ? { aspectRatio: `${PERSPECTIVE_COURT_W} / ${PERSPECTIVE_COURT_H}` } : undefined}
      >
        <img
          src={backgroundSvg}
          alt="Basketball court"
          className="bball-court-bg"
        />
        <svg
          className="bball-court-overlay"
          viewBox={`0 ${viewTop} ${viewWidth} ${viewHeight}`}
          preserveAspectRatio="none"
          style={{ pointerEvents: 'none' }}
        >
          <rect width={viewWidth} height={viewHeight} fill="transparent" style={{ pointerEvents: 'none' }} />

          {/* Misses and blocks are beneath the other markers. */}
          {markers.filter(m => !m.made && !['foul', 'turnover'].includes(m.kind)).map(({ play, sx, sy, alpha, kind }, i) => (
            <MissedMarker
              key={play.id ?? `miss-${i}`}
              sx={sx} sy={sy} opacity={alpha} isBlocked={kind === 'blocked'}
              onActivate={() => handleActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
          {markers.filter(m => m.kind === 'turnover').map(({ play, sx, sy, alpha }, i) => (
            <TurnoverMarker
              key={play.id ?? `turnover-${i}`}
              sx={sx} sy={sy} opacity={alpha}
              onActivate={() => handleActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
          {markers.filter(m => m.kind === 'foul').map(({ play, sx, sy, alpha }, i) => (
            <FoulMarker
              key={play.id ?? `foul-${i}`}
              sx={sx} sy={sy} opacity={alpha}
              onActivate={() => handleActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
          {/* Made shots on top */}
          {markers.filter(m => m.made).map(({ play, sx, sy, alpha }, i) => (
            <MadeMarker
              key={play.id ?? `made-${i}`}
              sx={sx} sy={sy} opacity={alpha}
              onActivate={() => handleActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
        </svg>
        {totalCount === 0 && (
          <div className="bball-court-empty">No shot data available</div>
        )}
        {tooltip && <CourtTooltip tooltip={tooltip} game={game} />}
      </div>
      <div className="bball-court-legend">
        <span className="bball-legend-item bball-legend-team">{awayAbbr} ← left</span>
        <span className="bball-legend-item">
          <svg width="16" height="16" viewBox="-8 -8 16 16">
            <circle r="7" fill={MADE_SHOT_COLOR} stroke="rgba(0,0,0,0.25)" strokeWidth="0.8" />
          </svg>
          Made
        </span>
        <span className="bball-legend-item">
          <svg width="16" height="16" viewBox="-8 -8 16 16">
            <line x1="-5" y1="-5" x2="5" y2="5" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" />
            <line x1="5" y1="-5" x2="-5" y2="5" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Missed
        </span>
        <span className="bball-legend-item">
          <svg width="16" height="16" viewBox="-8 -8 16 16">
            <circle r="6" fill="none" stroke="#1a1a1a" strokeWidth="2" />
          </svg>
          Turnover / Steal
        </span>
        <span className="bball-legend-item">
          <svg width="16" height="16" viewBox="-8 -8 16 16">
            <circle r="6" fill="#e53e3e" stroke="rgba(0,0,0,0.25)" strokeWidth="0.8" />
          </svg>
          Foul
        </span>
        <span className="bball-legend-item bball-legend-team">right → {homeAbbr}</span>
      </div>
    </div>
  );
}

// ── Play-by-play list ─────────────────────────────────────────────────────────

const SKIP_TYPES = new Set([
  'end of period', 'start of period', 'end period', 'start period',
  'period start', 'period end', 'end of game', 'start of game',
  'game start', 'game end', 'end game', 'official timeout',
]);

function shouldSkip(play) {
  const t = (play.type?.text || '').toLowerCase();
  if (SKIP_TYPES.has(t)) return true;
  if (t.startsWith('end ') && !play.text) return true;
  return false;
}

export function PlayList({ plays, game }) {
  if (!plays?.length) return null;

  const filtered = useMemo(() =>
    [...plays].reverse().filter(p => p.text && !shouldSkip(p)),
  [plays]);

  if (!filtered.length) return null;

  return (
    <ul className="bball-plays">
      {filtered.map((play, i) => {
        const kind = classifyPlay(play);
        const color = PLAY_COLORS[kind] ?? PLAY_COLORS.other;
        const logo = getPlayTeamLogo(play, game);
        const isScoring = play.scoringPlay && play.scoreValue > 0;
        return (
          <li key={play.id ?? i} className={`bball-play${isScoring ? ' is-score' : ''}`}>
            <span className="bball-play-dot" style={{ background: color }} />
            <span className="bball-play-time">
              {PERIOD_LABEL(play.period?.number ?? 1)}
              {play.clock?.displayValue ? ` ${play.clock.displayValue}` : ''}
            </span>
            <TeamLogo logo={logo} size={14} />
            <span className="bball-play-body">
              <span className="bball-play-type">{formatPlayType(play)}</span>
              {play.text && <span className="bball-play-desc">{play.text}</span>}
            </span>
            {isScoring && (
              <span className="bball-play-score">{play.awayScore}–{play.homeScore}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ScoringList({ plays, game }) {
  if (!plays?.length) return null;

  const scoring = useMemo(() =>
    [...plays].reverse().filter(p => p.scoringPlay && p.scoreValue > 0),
  [plays]);

  if (!scoring.length) return <div className="bball-empty-tab">No scoring plays recorded yet.</div>;

  return (
    <ul className="bball-plays">
      {scoring.map((play, i) => {
        const kind = classifyPlay(play);
        const color = PLAY_COLORS[kind] ?? PLAY_COLORS.two;
        const logo = getPlayTeamLogo(play, game);
        const time = [PERIOD_LABEL(play.period?.number ?? 1), play.clock?.displayValue].filter(Boolean).join(' ');
        return (
          <li key={play.id ?? i} className="bball-play is-score">
            <span className="bball-play-dot" style={{ background: color }} />
            <span className="bball-play-time">{time}</span>
            <TeamLogo logo={logo} size={14} />
            <span className="bball-play-body">
              <span className="bball-play-type">{play.type?.text ?? '—'}</span>
              {play.text && <span className="bball-play-desc">{play.text}</span>}
            </span>
            <span className="bball-play-score">{play.awayScore}–{play.homeScore}</span>
          </li>
        );
      })}
    </ul>
  );
}

export { PLAY_COLORS };
