import React, { useMemo, useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import courtSvg from '../../../../public/basketball-court.svg';
import nbaCourtSvg from '../../../../public/nba-light.svg';
import ncaamCourtSvg from '../../../../public/ncaam-light.svg';
import ncaawCourtSvg from '../../../../public/ncaaw-light.svg';
import { getPeriodLabel } from '../../../services/periodLabels';
import './BasketballCourt.css';

// ESPN's play coordinates (NBA and college) are relative to the basket being attacked:
// x runs 0-50 across the court and y is the distance in feet from the RIM CENTRE (not the
// baseline), so a dunk is y ≈ 0-1 and y < 0 is behind the rim. The rim sits 5.25 ft in front
// of the baseline, which is what the court art is drawn from.
const RIM_FROM_BASELINE = 5.25;
// The free-throw line is 19 ft from the baseline, i.e. 13.75 ft from the rim centre.
const FREE_THROW_FROM_RIM = 13.75;
const COURT_LENGTH = 94;
const COURT_WIDTH = 50;
const PERSPECTIVE_COURT_W = 722;
const PERSPECTIVE_COURT_TOP = 120;
const PERSPECTIVE_COURT_H = 130;
const SENTINEL = -214748340;
const MADE_SHOT_COLOR = '#3182ce';
// Filled markers (made, foul) use this radius; the turnover ring is drawn one unit smaller because its
// 2px stroke is centred on the circle, so every circle ends up with the same outer diameter.
const MARKER_RADIUS = 8;
const TURNOVER_RING_RADIUS = MARKER_RADIUS - 1;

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

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const isOffensiveFoul = play =>
  /(^|[^a-z])(offensive|charge)([^a-z]|$)/i.test(play.type?.text ?? '');

/**
 * The side (basket) a play's coordinate is measured from. For shots, blocks and turnovers that
 * is the acting team's own attacking basket. A defensive foul (shooting, personal, loose ball…)
 * happens at the basket the *opponent* is attacking, so it belongs on the opponent's half.
 */
function getAttackingSide(play, kind, game) {
  const side = getSide(play, game);
  if (!side || kind !== 'foul' || isOffensiveFoul(play)) return side;
  return side === 'left' ? 'right' : 'left';
}

function getSide(play, game) {
  if (!game) return null;
  const tid = String(play.team?.id ?? '');
  if (String(game.homeTeam?.id) === tid) return 'right';
  if (String(game.awayTeam?.id) === tid) return 'left';
  return null;
}

export const PERIOD_LABEL = (p, league = 'nba') =>
  getPeriodLabel(league, p, { short: true });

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

/** Text a screen reader announces for a marker; also what the tooltip shows. */
function describePlay(play, game) {
  const time = [PERIOD_LABEL(play.period?.number ?? 1, game?.league), play.clock?.displayValue].filter(Boolean).join(' ');
  return [time, formatPlayType(play), play.text].filter(Boolean).join(', ');
}

/**
 * Pointer, touch and keyboard behaviour shared by every marker: hover/click/focus show the
 * tooltip, blur/leave/Escape hide it, Enter and Space show it for keyboard users.
 */
function markerInteraction({ label, onActivate, onDeactivate, onFocusActivate }) {
  return {
    tabIndex: 0,
    role: 'button',
    'aria-label': label,
    onMouseEnter: onActivate,
    onMouseLeave: onDeactivate,
    onClick: onActivate,
    onFocus: onFocusActivate ?? onActivate,
    onBlur: onDeactivate,
    onKeyDown: event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onActivate();
      } else if (event.key === 'Escape') {
        onDeactivate();
      }
    },
  };
}

function MadeMarker({ sx, sy, opacity, r = MARKER_RADIUS, label, onActivate, onDeactivate, onFocusActivate }) {
  return (
    <g
      {...markerInteraction({ label, onActivate, onDeactivate, onFocusActivate })}
      className="court-marker made-shot-marker"
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
    >
      <circle r={r} fill={MADE_SHOT_COLOR} stroke="rgba(0,0,0,0.3)" strokeWidth="0.8" />
      <circle r={r + 4} fill="transparent" />
    </g>
  );
}

function MissedMarker({ sx, sy, opacity, isBlocked, label, onActivate, onDeactivate, onFocusActivate }) {
  const s = 5;
  return (
    <g
      {...markerInteraction({ label, onActivate, onDeactivate, onFocusActivate })}
      className={`court-marker missed-shot-marker${isBlocked ? ' blocked-shot-marker' : ''}`}
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
    >
      <line x1={-s} y1={-s} x2={s} y2={s} className="bball-mark-ink" strokeWidth="2" strokeLinecap="round" />
      <line x1={s} y1={-s} x2={-s} y2={s} className="bball-mark-ink" strokeWidth="2" strokeLinecap="round" />
      <circle r={9} fill="transparent" />
    </g>
  );
}

function TurnoverMarker({ sx, sy, opacity, label, onActivate, onDeactivate, onFocusActivate }) {
  return (
    <g
      {...markerInteraction({ label, onActivate, onDeactivate, onFocusActivate })}
      className="court-marker turnover-marker"
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
    >
      <circle r={TURNOVER_RING_RADIUS} fill="none" className="bball-mark-ink" strokeWidth="2" />
      <circle r={MARKER_RADIUS + 4} fill="transparent" />
    </g>
  );
}

function FoulMarker({ sx, sy, opacity, label, onActivate, onDeactivate, onFocusActivate }) {
  return (
    <g
      {...markerInteraction({ label, onActivate, onDeactivate, onFocusActivate })}
      className="court-marker foul-marker"
      transform={`translate(${sx},${sy})`}
      opacity={opacity}
      style={{ cursor: 'pointer', pointerEvents: 'all' }}
    >
      <circle r={MARKER_RADIUS} fill="#e53e3e" stroke="rgba(0,0,0,0.3)" strokeWidth="0.8" />
      <circle r={MARKER_RADIUS + 4} fill="transparent" />
    </g>
  );
}

// A scroll this soon after a marker gained keyboard focus is the browser scrolling it into view.
const FOCUS_SCROLL_GRACE_MS = 300;
const TOOLTIP_GAP = 12;
const TOOLTIP_VIEWPORT_MARGIN = 8;

/**
 * Rendered in a portal with fixed positioning so it is never clipped by the court's
 * rounded/overflow-hidden container or by the scrolling detail pane. The court strip is
 * shorter than the tooltip, so it has to be free to extend past it.
 */
function CourtTooltip({ tooltip, game }) {
  const { play, anchorX, anchorY } = tooltip;
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  const time = [PERIOD_LABEL(play.period?.number ?? 1, game?.league), play.clock?.displayValue].filter(Boolean).join(' ');
  const logo = getPlayTeamLogo(play, game);

  // Measure before paint, then place beside the marker and keep it inside the viewport.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const viewportW = document.documentElement.clientWidth;
    const viewportH = window.innerHeight;
    const margin = TOOLTIP_VIEWPORT_MARGIN;
    let left = anchorX + TOOLTIP_GAP;
    if (left + width > viewportW - margin) left = anchorX - TOOLTIP_GAP - width;
    left = clamp(left, margin, Math.max(margin, viewportW - width - margin));
    const top = clamp(anchorY - height / 2, margin, Math.max(margin, viewportH - height - margin));
    setPos({ left, top });
  }, [anchorX, anchorY, play]);

  return createPortal(
    <div
      ref={ref}
      className="court-tooltip"
      role="tooltip"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      <div className="court-tooltip-header">
        {logo && <img src={logo} className="court-tooltip-logo" alt="" />}
        {time && <span className="court-tooltip-time">{time}</span>}
      </div>
      <div className="court-tooltip-type">{formatPlayType(play)}</div>
      {play.text && <div className="court-tooltip-desc">{play.text}</div>}
    </div>,
    document.body
  );
}

export function BasketballCourt({ plays = [], isLive, game }) {
  const [tooltip, setTooltip] = useState(null);
  const containerRef = useRef(null);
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
  // Away team → left half; home team → right half (fouls: the half of the team being fouled).
  // ESPN coordinates measure distance from the rim of the basket being attacked.
  const markers = useMemo(() => {
    const chartedPlays = plays.filter(play => {
      const kind = getCourtMarkerKind(play);
      return kind && (isValidCoord(play.coordinate) || (kind === 'shot' && isFreeThrowPlay(play)));
    });
    const display = isLive ? chartedPlays.slice(-10) : chartedPlays;
    const n = display.length;
    return display.map((play, idx) => {
      const kind = getCourtMarkerKind(play);
      const side = getSide(play, game);
      const { x: rx, y: ry } = isValidCoord(play.coordinate)
        && (!isFreeThrowPlay(play) || hasFreeThrowPosition(play))
        ? play.coordinate
        : {
          x: COURT_WIDTH / 2,
          y: isPerspectiveCourt
            ? FREE_THROW_FROM_RIM
            : side === 'right' ? 75 : 19,
        };
      let sx;
      let sy;
      if (isPerspectiveCourt) {
        // Distance from the baseline of the basket being attacked, then mirrored for the right half.
        const fromBaseline = clamp(ry + RIM_FROM_BASELINE, 0, COURT_LENGTH);
        const courtY = getAttackingSide(play, kind, game) === 'right'
          ? COURT_LENGTH - fromBaseline
          : fromBaseline;
        ({ sx, sy } = toPerspectiveSvg(clamp(rx, 0, COURT_WIDTH), courtY));
      } else {
        const courtY = normalizeShotToSide(ry, side);
        sx = (courtY / 94) * 940;
        sy = ((50 - rx) / 50) * 500;
      }
      return {
        play, sx, sy, kind,
        made: isMadeShot(play),
        alpha: isLive
          ? 0.35 + (idx / Math.max(n - 1, 1)) * 0.65
          : (play.scoringPlay ? 1 : 0.7),
      };
    });
  }, [plays, isLive, game, isPerspectiveCourt]);

  const lastFocusActivation = useRef(0);

  const handleActivate = useCallback((sx, sy, play) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setTooltip({
      play,
      anchorX: rect.left + (sx / viewWidth) * rect.width,
      anchorY: rect.top + ((sy - viewTop) / viewHeight) * rect.height,
    });
  }, [viewWidth, viewHeight, viewTop]);
  const handleDeactivate = useCallback(() => setTooltip(null), []);

  // Focusing a marker can scroll it into view; that scroll must not immediately close its tooltip.
  const handleFocusActivate = useCallback((sx, sy, play) => {
    lastFocusActivation.current = Date.now();
    handleActivate(sx, sy, play);
  }, [handleActivate]);

  // The tooltip is anchored in viewport coordinates, so drop it if the page moves underneath it.
  // A tap or click anywhere but on a marker, or Escape, also closes it (touch screens have no hover).
  useEffect(() => {
    if (!tooltip) return undefined;
    const closeOnScroll = () => {
      if (Date.now() - lastFocusActivation.current < FOCUS_SCROLL_GRACE_MS) return;
      handleDeactivate();
    };
    const closeOnOutsidePress = event => {
      if (!event.target?.closest?.('.court-marker')) handleDeactivate();
    };
    const closeOnEscape = event => {
      if (event.key === 'Escape') handleDeactivate();
    };
    window.addEventListener('scroll', closeOnScroll, true);
    window.addEventListener('resize', handleDeactivate);
    document.addEventListener('pointerdown', closeOnOutsidePress);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('scroll', closeOnScroll, true);
      window.removeEventListener('resize', handleDeactivate);
      document.removeEventListener('pointerdown', closeOnOutsidePress);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [tooltip, handleDeactivate]);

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
        ref={containerRef}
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
          role="group"
          aria-label={isLive ? 'Last 10 plays on the court' : 'Shot chart'}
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
              label={describePlay(play, game)}
              onActivate={() => handleActivate(sx, sy, play)}
              onFocusActivate={() => handleFocusActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
          {markers.filter(m => m.kind === 'turnover').map(({ play, sx, sy, alpha }, i) => (
            <TurnoverMarker
              key={play.id ?? `turnover-${i}`}
              sx={sx} sy={sy} opacity={alpha}
              label={describePlay(play, game)}
              onActivate={() => handleActivate(sx, sy, play)}
              onFocusActivate={() => handleFocusActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
          {markers.filter(m => m.kind === 'foul').map(({ play, sx, sy, alpha }, i) => (
            <FoulMarker
              key={play.id ?? `foul-${i}`}
              sx={sx} sy={sy} opacity={alpha}
              label={describePlay(play, game)}
              onActivate={() => handleActivate(sx, sy, play)}
              onFocusActivate={() => handleFocusActivate(sx, sy, play)}
              onDeactivate={handleDeactivate}
            />
          ))}
          {/* Made shots on top */}
          {markers.filter(m => m.made).map(({ play, sx, sy, alpha }, i) => (
            <MadeMarker
              key={play.id ?? `made-${i}`}
              sx={sx} sy={sy} opacity={alpha}
              label={describePlay(play, game)}
              onActivate={() => handleActivate(sx, sy, play)}
              onFocusActivate={() => handleFocusActivate(sx, sy, play)}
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
            <line x1="-5" y1="-5" x2="5" y2="5" className="bball-legend-ink" strokeWidth="2" strokeLinecap="round" />
            <line x1="5" y1="-5" x2="-5" y2="5" className="bball-legend-ink" strokeWidth="2" strokeLinecap="round" />
          </svg>
          Missed
        </span>
        <span className="bball-legend-item">
          <svg width="16" height="16" viewBox="-8 -8 16 16">
            <circle r="6" fill="none" className="bball-legend-ink" strokeWidth="2" />
          </svg>
          Turnover / Steal
        </span>
        <span className="bball-legend-item">
          <svg width="16" height="16" viewBox="-8 -8 16 16">
            <circle r="7" fill="#e53e3e" stroke="rgba(0,0,0,0.25)" strokeWidth="0.8" />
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
              {PERIOD_LABEL(play.period?.number ?? 1, game?.league)}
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
        const time = [PERIOD_LABEL(play.period?.number ?? 1, game?.league), play.clock?.displayValue].filter(Boolean).join(' ');
        return (
          <li key={play.id ?? i} className="bball-play is-score">
            <span className="bball-play-dot" style={{ background: color }} />
            <span className="bball-play-time">{time}</span>
            <TeamLogo logo={logo} size={14} />
            <span className="bball-play-body">
              <span className="bball-play-type">{formatPlayType(play)}</span>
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
