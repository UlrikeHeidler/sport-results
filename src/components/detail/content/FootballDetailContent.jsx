import React, { useState, useMemo } from 'react';
import { isGameScheduled } from '../../../config/constants';
import { getPeriodLabel } from '../../../services/periodLabels';
import { getDownSuffix } from '../../../utils/gameHelpers';
import { getFootballFieldPosition } from '../../../utils/footballFieldPosition';
import { LastPlay, resolveTeamLogo } from './LastPlay';
import TeamStatBars, { buildStatRow } from './TeamStatBars';
import './DetailContent.css';

/* Helpers */
const statVal = (stats, name) =>
  stats?.find(s => s.name === name)?.displayValue ?? '—';

const statLabel = (stats, name) =>
  stats?.find(s => s.name === name)?.label ?? null;

function LineScore({ scoring, teams, game }) {
  if (!scoring?.length) return null;

  const periods = scoring.map(s => s.period?.number).filter(Boolean);
  const maxPeriod = Math.max(...periods, 4);
  const cols = Array.from({ length: maxPeriod }, (_, i) => i + 1);

  // ESPN scoring gives cumulative scores; calculate per-period deltas
  const homeByPeriod = {};
  const awayByPeriod = {};
  let prevHome = 0, prevAway = 0;
  [...scoring].sort((a, b) => (a.period?.number ?? 0) - (b.period?.number ?? 0)).forEach(s => {
    const p = s.period?.number;
    if (!p) return;
    homeByPeriod[p] = (s.homeScore ?? 0) - prevHome;
    awayByPeriod[p] = (s.awayScore ?? 0) - prevAway;
    prevHome = s.homeScore ?? prevHome;
    prevAway = s.awayScore ?? prevAway;
  });

  const lastScore = scoring.at(-1) ?? {};
  const away = teams?.find(t => t.homeAway === 'away')?.team;
  const home = teams?.find(t => t.homeAway === 'home')?.team;

  return (
    <div className="linescore-wrap">
      <table className="linescore">
        <thead>
          <tr>
            <th></th>
            {cols.map(p => <th key={p}>{getPeriodLabel(game?.league, p, { short: true })}</th>)}
            <th className="total-col">T</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{away?.abbreviation ?? 'AWY'}</td>
            {cols.map(p => <td key={p}>{awayByPeriod[p] ?? '—'}</td>)}
            <td className="total-col">{lastScore.awayScore ?? '—'}</td>
          </tr>
          <tr>
            <td>{home?.abbreviation ?? 'HME'}</td>
            {cols.map(p => <td key={p}>{homeByPeriod[p] ?? '—'}</td>)}
            <td className="total-col">{lastScore.homeScore ?? '—'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function ScoringPlays({ plays, game }) {
  if (!plays?.length) return <div className="detail-empty">No scoring plays yet</div>;
  return (
    <ul className="score-plays">
      {[...plays].reverse().map((play, i) => (
        <li key={i} className="score-play">
          <span className="score-play-badge">
            {getPeriodLabel(game?.league, play.period?.number, { short: true }) || '?'}
          </span>
          <span className="score-play-text">{play.text ?? play.type?.text ?? '—'}</span>
          <span className="score-play-score">
            {play.awayScore ?? play.score?.awayScore ?? ''}–{play.homeScore ?? play.score?.homeScore ?? ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── Drive helpers ──────────────────────────────────────── */
function driveResultMeta(result = '') {
  const r = result.toUpperCase();
  if (r.includes('TD') || r === 'TOUCHDOWN')                               return { cls: 'drive-result--td',       label: result || 'TD' };
  if (r.includes('FG') || r === 'FIELD GOAL')                              return { cls: 'drive-result--fg',       label: result || 'FG' };
  if (r === 'INT' || r === 'INTERCEPTION' || r.includes('FUMBLE'))         return { cls: 'drive-result--turnover', label: result || 'TO' };
  if (r === 'SAFETY')                                                       return { cls: 'drive-result--safety',   label: result || 'Safety' };
  return { cls: 'drive-result--other', label: result || '—' };
}

function DriveRow({ drive, teamInfo, game }) {
  const [open, setOpen] = useState(false);
  const plays   = drive.plays ?? [];
  const logo    = teamInfo?.logo;
  const abbr    = teamInfo?.abbreviation ?? drive.team?.abbreviation ?? '?';
  const color   = teamInfo?.color ? `#${teamInfo.color}` : null;
  const period  = drive.start?.period?.number ?? drive.quarter?.number;
  const periodLabel = getPeriodLabel(game?.league, period, { short: true });
  const startText   = drive.start?.text ?? '';
  const yards   = drive.yards ?? drive.yardGained ?? 0;
  const numPlays = drive.offensivePlays ?? plays.length;
  const elapsed = drive.timeElapsed?.displayValue;
  const duration = typeof elapsed === 'string' && /^\d+:[0-5]\d$/.test(elapsed.trim())
    ? elapsed.trim()
    : null;
  const result  = drive.shortDisplayResult ?? drive.result ?? drive.displayResult ?? '';
  const { cls: resCls, label: resLabel } = driveResultMeta(result);
  const isScoring = resCls === 'drive-result--td' || resCls === 'drive-result--fg' || resCls === 'drive-result--safety';

  return (
    <div className={`drive-row${isScoring ? ' drive-row--scoring' : ''}`}>
      {color && <span className="drive-accent" style={{ background: color }} />}
      <button
        className="drive-header"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        <span className="drive-team-logo">
          {logo
            ? <img src={logo} alt={abbr} className="drive-logo-img" />
            : <span className="drive-logo-abbr">{abbr}</span>}
        </span>
        <span className="drive-period">{periodLabel}</span>
        <span className="drive-start">{startText}</span>
        <span className="drive-stats">
          <span className="drive-stat-num">
            {numPlays} pl · {yards} yds{duration ? ` · ${duration}` : ''}
          </span>
          <span className={`drive-result ${resCls}`}>{resLabel}</span>
        </span>
        <span className="drive-chevron" aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>
      {open && plays.length > 0 && (
        <ul className="drive-plays-list">
          {/* Newest play first, like the drive list itself (ESPN delivers plays oldest first) */}
          {[...plays].reverse().map((play, i) => {
            const down = play.start?.down;
            const dist = play.start?.distance;
            const yds  = play.statYardage ?? play.yards ?? null;
            return (
              <li key={play.id ?? i} className={`drive-play${play.scoringPlay ? ' drive-play--scoring' : ''}`}>
                {down != null && dist != null
                  ? <span className="drive-play-down">{down}&amp;{dist}</span>
                  : <span className="drive-play-down" />}
                <span className="drive-play-text">{play.text ?? play.type?.text ?? '—'}</span>
                {yds != null && (
                  <span className={`drive-play-yards${yds > 0 ? ' drive-play-yards--pos' : yds < 0 ? ' drive-play-yards--neg' : ''}`}>
                    {yds > 0 ? `+${yds}` : yds}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ── Current Drive Field Visualization ─────────────────── */

export function isHomeTeamPossession(driveTeam, homeTeam) {
  if (driveTeam?.id != null && homeTeam?.id != null && String(driveTeam.id) === String(homeTeam.id)) {
    return true;
  }
  if (driveTeam?.abbreviation && homeTeam?.abbreviation) {
    return driveTeam.abbreviation.toUpperCase() === homeTeam.abbreviation.toUpperCase();
  }
  return false;
}

export function yardsToFieldPosition(yardsToEndzone, isHomeDrive) {
  const yards = Number(yardsToEndzone);
  return Math.max(0, Math.min(100, isHomeDrive ? yards : 100 - yards));
}

export function getDriveFieldPosition(position, isHomeDrive, driveTeam, homeTeam, awayTeam) {
  const positionTeam = position?.team ?? driveTeam;
  const positionIsHomeDrive = isHomeTeamPossession(positionTeam, homeTeam)
    ? true
    : isHomeTeamPossession(positionTeam, awayTeam)
      ? false
      : isHomeDrive;

  // Blank or non-numeric values must not become 0, which would put the ball in the end zone.
  const rawYards = position?.yardsToEndzone;
  const hasYards = typeof rawYards === 'number'
    ? Number.isFinite(rawYards)
    : typeof rawYards === 'string' && rawYards.trim() !== '' && Number.isFinite(Number(rawYards));
  if (hasYards) {
    return yardsToFieldPosition(rawYards, positionIsHomeDrive);
  }

  const textMatch = String(position?.text ?? '').trim().match(/^(.+?)\s+(\d+)$/);
  if (textMatch) {
    const label = textMatch[1].toUpperCase();
    const yards = Number(textMatch[2]);
    let ownSide = null;
    if (/^(OWN|OUR)$/.test(label)) ownSide = true;
    else if (/^(OPP|OPPONENT)$/.test(label)) ownSide = false;
    else if (positionTeam?.abbreviation && label === positionTeam.abbreviation.toUpperCase()) ownSide = true;
    else if (homeTeam?.abbreviation && label === homeTeam.abbreviation.toUpperCase()) {
      ownSide = positionIsHomeDrive;
    } else if (awayTeam?.abbreviation && label === awayTeam.abbreviation.toUpperCase()) {
      ownSide = !positionIsHomeDrive;
    }

    if (ownSide !== null) {
      return positionIsHomeDrive ? (ownSide ? 100 - yards : yards) : (ownSide ? yards : 100 - yards);
    }
  }

  const yardLine = position?.yardLine;
  const teamId = position?.team?.id;
  if (yardLine == null || teamId == null) return null;
  if (String(teamId) === String(awayTeam?.id)) return Number(yardLine);
  if (String(teamId) === String(homeTeam?.id)) return 100 - Number(yardLine);
  return null;
}

const isTimeoutPlay = (play) =>
  /\btime[\s-]?out\b/i.test(`${play?.type?.text ?? ''} ${play?.text ?? ''}`);

// Events ESPN lists inside a drive that are not a snap from the line of scrimmage. Their start/end
// coordinates describe something else (the kicker's 35, the next kickoff spot, a period marker),
// so drawing them puts false lines on the field, usually red and running to an end zone.
const NON_SCRIMMAGE_TYPE =
  /\b(kick[\s-]?off|onside|punt|field goal|extra point|two[\s-]?point|end (of )?(period|quarter|half|game|regulation)|start (of )?(period|quarter|half|game)|coin toss|two[\s-]?minute|official)\b/i;

export const isNonScrimmagePlay = (play) =>
  isTimeoutPlay(play) || NON_SCRIMMAGE_TYPE.test(String(play?.type?.text ?? ''));

function FieldDriveVisual({ drive, teams, game, positionOverride, hideDriveHistory = false }) {
  // SVG coordinate space: 0 0 120 80
  // x=0..10 = away EZ, x=10..110 = 100-yard field, x=110..120 = home EZ
  // All positions are normalised to "SVG yards from the away goal line" (0=away GL, 100=home GL).
  // Away team drives left→right (position increases). Home team drives right→left (position decreases).
  const EZ = 10, W = 120, H = 80, MID = H / 2;

  // Use game prop as authoritative home/away source so that mismatched boxscore
  // homeAway labels can't invert drive direction.
  const allBoxTeams = teams?.map(t => t.team).filter(Boolean) ?? [];
  const findById = (id) => allBoxTeams.find(t => t.id != null && String(t.id) === String(id));
  const homeTeam = findById(game?.homeTeam?.id) ?? teams?.find(t => t.homeAway === 'home')?.team;
  const awayTeam = findById(game?.awayTeam?.id) ?? teams?.find(t => t.homeAway === 'away')?.team;
  const EZ_STRIPE = 0.6;
  // Only accept 6-digit hex from the API; anything else falls back to a neutral color.
  const safeColor = (c) => (typeof c === 'string' && /^[0-9a-fA-F]{6}$/.test(c) ? `#${c}` : '#64748b');
  const awayColor = safeColor(awayTeam?.color);
  const homeColor = safeColor(homeTeam?.color);
  const awayLogo  = awayTeam?.logo;
  const homeLogo  = homeTeam?.logo;
  const toX = p => EZ + Math.max(0, Math.min(100, p));

  // Away team scores in the home EZ (right); home team scores in the away EZ (left).
  // yardsToEndzone always counts toward the SCORING end zone, so the mapping differs by team.
  const isHomeDrive = isHomeTeamPossession(drive.team, homeTeam);
  // Convert ESPN yardsToEndzone → SVG position (0=away GL, 100=home GL)
  // Away scores in home EZ (right=100): yte shrinks as they advance → pos = 100 - yte
  // Home scores in away EZ (left=0):    yte shrinks as they advance → pos = yte

  const driveStartPos = (hideDriveHistory ? positionOverride : null) ?? (() => {
    return getDriveFieldPosition(drive.start, isHomeDrive, drive.team, homeTeam, awayTeam) ??
      (isHomeDrive ? 80 : 20);
  })();

  const plays = hideDriveHistory ? [] : (drive.plays ?? []).filter(play => !isNonScrimmagePlay(play));
  let curPos = driveStartPos;
  let firstPlayStart = null;
  const segments = plays.map((play, idx) => {
    let sp, ep;
    const startPosition = getDriveFieldPosition(play.start, isHomeDrive, drive.team, homeTeam, awayTeam);
    const endPosition = getDriveFieldPosition(play.end, isHomeDrive, drive.team, homeTeam, awayTeam);
    if (startPosition != null && endPosition != null) {
      sp = startPosition;
      ep = endPosition;
      if (firstPlayStart === null) firstPlayStart = startPosition;
    } else {
      // Fallback: cumulative statYardage
      sp = curPos;
      const yards = play.statYardage ?? 0;
      ep = Math.max(0, Math.min(100, sp + (isHomeDrive ? -yards : yards)));
    }
    curPos = ep;
    const yardsGained = isHomeDrive ? sp - ep : ep - sp;
    return { sp, ep, idx, yardsGained };
  });
  const lastSegment = segments.at(-1) ?? null;
  // The first snap is where the drive really began; the drive's own start text can fail to parse
  // (team labels differ between ESPN feeds) and would silently fall back to a default yard line.
  const startPos = (!hideDriveHistory && segments.length > 0 ? firstPlayStart : null) ?? driveStartPos;
  const currentPosition = (hideDriveHistory ? positionOverride : null) ?? lastSegment?.ep ?? startPos;
  const driveProgress = (lastSegment?.ep ?? currentPosition) - startPos;
  const driveProgressTowardEndZone = isHomeDrive ? -driveProgress : driveProgress;

  return (
    <div className="drive-field-wrapper">
    <svg viewBox={`0 0 ${W} ${H}`} className="drive-field-svg"
      preserveAspectRatio="none" aria-hidden="true">
      <defs>
      </defs>

      {/* Field: away EZ + 10 alternating yard bands + home EZ */}
      {/* End zones: neutral dark base so any logo stays visible; team color only as a faint tint + goal-line stripe */}
      <rect x={0} y={0} width={EZ} height={H} fill="#1a1a1a" />
      <rect x={0} y={0} width={EZ} height={H} fill={awayColor} opacity={0.18} />
      <rect x={EZ - EZ_STRIPE} y={0} width={EZ_STRIPE} height={H} fill={awayColor} />
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} x={(i + 1) * EZ} y={0} width={EZ} height={H}
          fill={i % 2 === 0 ? '#166534' : '#15803d'} />
      ))}
      <rect x={W - EZ} y={0} width={EZ} height={H} fill="#1a1a1a" />
      <rect x={W - EZ} y={0} width={EZ} height={H} fill={homeColor} opacity={0.18} />
      <rect x={W - EZ} y={0} width={EZ_STRIPE} height={H} fill={homeColor} />


      {/* 50-yard centre line */}
      <line x1={toX(50)} y1={0} x2={toX(50)} y2={H}
        stroke="white" strokeWidth={0.6} opacity={0.5} />


      <line
        className="drive-play-line"
        x1={toX(startPos)}
        y1={MID}
        x2={toX(lastSegment?.sp ?? currentPosition)}
        y2={MID}
        stroke={driveProgressTowardEndZone < 0 ? '#ef4444' : 'white'}
        strokeWidth="10"
        strokeLinecap="butt"
      />
      {lastSegment && (
        <line
          className="last-play-line"
          x1={toX(lastSegment.sp)}
          y1={MID}
          x2={toX(lastSegment.ep)}
          y2={MID}
          stroke={lastSegment.yardsGained < 0 ? '#ef4444' : 'white'}
          strokeWidth="10"
          strokeLinecap="butt"
        />
      )}
      {segments.length > 0 && (() => {
        const { sp, ep } = segments[segments.length - 1];
        const firstX = toX(Math.min(sp, ep));
        const secondX = toX(Math.max(sp, ep));
        const isZeroYardPlay = Math.abs(secondX - firstX) < 1;
        return (
          <g className="last-play-bounds">
            <line className="last-play-boundary" x1={firstX - (isZeroYardPlay ? 1 : 0)} y1={MID - 6} x2={firstX - (isZeroYardPlay ? 1 : 0)} y2={MID + 6} stroke="#7c3aed" strokeWidth="1.5" />
            <line className="last-play-boundary" x1={secondX + (isZeroYardPlay ? 1 : 0)} y1={MID - 6} x2={secondX + (isZeroYardPlay ? 1 : 0)} y2={MID + 6} stroke="#7c3aed" strokeWidth="1.5" />
          </g>
        );
      })()}
    </svg>
    {awayLogo && (
      <div className="ez-logo ez-logo-away">
        <img src={awayLogo} alt={awayTeam?.abbreviation ?? ''} />
      </div>
    )}
    {homeLogo && (
      <div className="ez-logo ez-logo-home">
        <img src={homeLogo} alt={homeTeam?.abbreviation ?? ''} />
      </div>
    )}
    {/* Yard numbers as HTML so they aren't distorted by the stretched SVG */}
    {[10,20,30,40,50,60,70,80,90].map(y => (
      <span key={y} className="yard-number" style={{ left: `calc(${(y + 10) / 120 * 100}%)` }}>{y > 50 ? 100 - y : y}</span>
    ))}
    </div>
  );
}

function CurrentDriveVisual({ data, teams, game }) {
  const drive = data?.drives?.current ?? {};
  const gameSituation = game?.situation ?? null;
  const situation = gameSituation ?? data?.situation ?? data?.header?.competitions?.[0]?.situation ?? null;
  const situationTeam = gameSituation?.possessionWhich === 'home'
    ? game?.homeTeam
    : gameSituation?.possessionWhich === 'away'
      ? game?.awayTeam
      : null;
  const hasSituation = !!situation;
  const hasDrivePlays = !!drive.plays?.length;
  if (!hasDrivePlays && !hasSituation) return null;

  const teamLookup = {};
  teams?.forEach(t => { if (t.team?.id) teamLookup[t.team.id] = t.team; });

  const driveTeamId = drive.team?.id;
  const situationTeamId = situationTeam?.id;
  const samePossession = !situationTeamId || !driveTeamId ||
    String(situationTeamId) === String(driveTeamId);
  const hasCurrentDrive = samePossession && hasDrivePlays;
  const currentDrive = hasCurrentDrive ? drive : {
    ...drive,
    team: situationTeam ?? drive.team,
    start: null,
    plays: []
  };
  const teamInfo     = teamLookup[currentDrive.team?.id];
  const logo         = teamInfo?.logo ?? currentDrive.team?.logo;
  const abbr         = teamInfo?.abbreviation ?? currentDrive.team?.abbreviation ?? '';
  const result       = drive.shortDisplayResult ?? drive.displayResult ?? null;
  const numPlays     = drive.offensivePlays ?? drive.plays?.length ?? 0;
  const yards        = drive.yards ?? 0;
  const lastPlay     = [...(drive.plays ?? [])].reverse().find(play => !isNonScrimmagePlay(play)) ??
    drive.plays?.[drive.plays.length - 1];
  const sitDown      = situation?.down ?? lastPlay?.end?.down ?? null;
  const sitDistance  = situation?.distance ?? lastPlay?.end?.distance ?? null;
  const sitText      = situation?.downDistanceText ?? lastPlay?.end?.downDistanceText ?? lastPlay?.start?.downDistanceText ?? null;
  const downDistText = sitText ?? (sitDown ? `${sitDown}${getDownSuffix(sitDown)} & ${sitDistance ?? '—'}` : null);
  const positionOverride = getFootballFieldPosition(gameSituation);

  return (
    <div className="current-drive">
      <div className="current-drive-hdr">
        {logo
          ? <img src={logo} alt={abbr} className="current-drive-logo" />
          : <span className="current-drive-abbr">{abbr}</span>}
        <div className="current-drive-meta">
          <span className="current-drive-label">{hasCurrentDrive ? 'Drive in Progress' : 'Current Possession'}</span>
          {hasCurrentDrive && (
            <span className="current-drive-stats">
              {numPlays} plays · {yards} yds{result ? ` · ${result}` : ''}
            </span>
          )}
        </div>
        {downDistText && <span className="current-drive-situation">{downDistText}</span>}
      </div>
      <FieldDriveVisual
        drive={currentDrive}
        teams={teams}
        game={game}
        positionOverride={positionOverride}
        hideDriveHistory={!hasCurrentDrive}
      />
    </div>
  );
}

function DrivesList({ drives, teams, game }) {
  const currentDrive = drives?.current;
  const previousDrives = (drives?.previous ?? []).filter(drive =>
    drive !== currentDrive &&
    (currentDrive?.id == null || drive?.id == null || String(drive.id) !== String(currentDrive.id))
  );
  const all = [
    ...previousDrives,
    ...(currentDrive ? [currentDrive] : []),
  ];
  if (!all.length) return <div className="detail-empty">No drive data available</div>;

  // Build logo/color lookup from boxscore teams (drives API doesn't include logos)
  const teamById = {};
  teams?.forEach(t => { if (t.team?.id) teamById[t.team.id] = t.team; });

  return (
    <div className="drives-list">
      {[...all].reverse().map((drive, i) => (
        <DriveRow
          key={drive.id ?? i}
          drive={drive}
          teamInfo={teamById[drive.team?.id] ?? null}
          game={game}
        />
      ))}
    </div>
  );
}

function cleanConditionText(value) {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 80) : null;
}

function getGameConditions(game, gameInfo) {
  const venue = gameInfo?.venue;
  const venueName = cleanConditionText(venue?.fullName) || cleanConditionText(game?.venue);
  const address = venue?.address;
  const city = cleanConditionText(address?.city);
  const state = cleanConditionText(address?.state);
  const location = [venueName, city, state].filter(Boolean).join(', ');
  const weather = game?.indoor === false ? gameInfo?.weather : null;
  const weatherDetails = [];

  if (typeof weather?.temperature === 'number' && Number.isFinite(weather.temperature)) {
    weatherDetails.push(`${weather.temperature}°F`);
  }
  const condition = cleanConditionText(weather?.conditionId);
  if (condition) weatherDetails.push(condition);
  if (typeof weather?.gust === 'number' && Number.isFinite(weather.gust) && weather.gust >= 0) {
    weatherDetails.push(`gusts ${weather.gust} mph`);
  }
  if (typeof weather?.precipitation === 'number' &&
      Number.isFinite(weather.precipitation) && weather.precipitation >= 0) {
    weatherDetails.push(`precipitation ${weather.precipitation}%`);
  }

  if (!location && !weatherDetails.length) return null;
  return [
    location ? `Location: ${location}.` : null,
    weatherDetails.length ? `Weather: ${weatherDetails.join(', ')}.` : null,
  ].filter(Boolean).join(' ');
}

function ratioPercent(value) {
  if (typeof value !== 'string') return 0;
  const match = /^\s*(\d+)\s*[-/]\s*(\d+)\s*$/.exec(value);
  if (!match) return 0;
  const made = Number(match[1]);
  const attempts = Number(match[2]);
  return attempts > 0 ? (made / attempts) * 100 : 0;
}

function possessionSeconds(value) {
  if (typeof value !== 'string') return 0;
  const match = /^(\d+):([0-5]\d)$/.exec(value.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

function TeamStats({ teams, game, gameInfo }) {
  const away = Array.isArray(teams) ? teams.find(t => t?.homeAway === 'away') : null;
  const home = Array.isArray(teams) ? teams.find(t => t?.homeAway === 'home') : null;
  if (!away || !home) return <div className="detail-empty">No team stats available</div>;

  const statGroups = [
    {
      label: 'Scoring & yardage',
      stats: [
        { name: 'totalYards', label: 'Total Yards' },
        { name: 'firstDowns', label: 'First Downs' },
      ],
    },
    {
      label: 'Passing',
      stats: [
        { name: 'netPassingYards', label: 'Pass Yds' },
        {
          name: 'completionAttempts',
          label: 'Completions / Attempts',
          barValue: ratioPercent,
        },
        { name: 'yardsPerPass', label: 'Yards per Pass' },
      ],
    },
    {
      label: 'Rushing',
      stats: [
        { name: 'rushingYards', label: 'Rush Yds' },
        { name: 'rushingAttempts', label: 'Rushing Attempts' },
        { name: 'yardsPerRushAttempt', label: 'Yards per Rush' },
      ],
    },
    {
      label: 'Downs & conversions',
      stats: [
        { name: 'thirdDownEff', label: '3rd Down Efficiency', barValue: ratioPercent },
        { name: 'fourthDownEff', label: '4th Down Efficiency', barValue: ratioPercent },
      ],
    },
    {
      label: 'Ball control & discipline',
      stats: [
        { name: 'possessionTime', label: 'Time of Possession', barValue: possessionSeconds },
        { name: 'turnovers', label: 'Turnovers' },
        { name: 'fumblesLost', label: 'Fumbles Lost' },
        { name: 'interceptions', label: 'Interceptions Thrown' },
        { name: 'totalPenaltiesYards', label: 'Penalties (Count-Yards)' },
      ],
    },
  ];

  const groups = statGroups.map(({ label, stats }) => ({
    label,
    rows: stats.map(({ name, label: fallbackLabel, barValue }) => {
      const labelText = statLabel(away.statistics, name) || statLabel(home.statistics, name) || fallbackLabel;
      const awayValue = statVal(away.statistics, name);
      const homeValue = statVal(home.statistics, name);
      return buildStatRow(
        labelText,
        awayValue,
        homeValue,
        barValue ? barValue(awayValue) : awayValue,
        barValue ? barValue(homeValue) : homeValue,
      );
    }),
  }));
  const conditions = getGameConditions(game, gameInfo);

  return (
    <>
      {conditions && <p className="football-game-conditions">{conditions}</p>}
      <TeamStatBars away={away} home={home} groups={groups} />
    </>
  );
}

// Groups to show and the stat label whitelist (ESPN labels, order-sensitive)
const PS_GROUPS = [
  { key: 'passing',   label: 'Passing',   keep: ['C/ATT','YDS','AVG','TD','INT','SACKS','QBR','RTG'] },
  { key: 'rushing',   label: 'Rushing',   keep: ['CAR','YDS','AVG','TD','LONG'] },
  { key: 'receiving', label: 'Receiving', keep: ['REC','TGTS','YDS','AVG','TD','LONG'] },
  { key: 'defensive', label: 'Defense',   keep: ['TOT','SOLO','SACKS','TFL','PD','QB HUR','QB HTS','TD'] },
  { key: 'fumbles', label: 'Fumbles', keep: ['FUM','LOST','REC'] },
  { key: 'interceptions', label: 'Interceptions', keep: ['INT','YDS','TD'] },
  { key: 'kickReturns', label: 'Kick Returns', keep: ['NO','YDS','AVG','LONG','TD'] },
  { key: 'puntReturns', label: 'Punt Returns', keep: ['NO','YDS','AVG','LONG','TD'] },
  { key: 'kicking', label: 'Kicking', keep: ['FG','PCT','LONG','XP','PTS'] },
  { key: 'punting', label: 'Punting', keep: ['NO','YDS','AVG','TB','In 20','LONG'] },
];

// Jersey numbers come straight from the API: only a plain 1-3 digit number is shown.
export function formatJerseyNumber(jersey) {
  const text = typeof jersey === 'number' ? String(jersey) : typeof jersey === 'string' ? jersey.trim() : '';
  return /^\d{1,3}$/.test(text) ? text : '';
}

// Same table layout as the hockey player stats (see HockeyDetailContent).
function PlayerStatTable({ group }) {
  // Filter columns to the whitelist; record which indices to show
  const allLabels = Array.isArray(group?.labels) ? group.labels : [];
  const keep = PS_GROUPS.find(g => g.key === group?.name)?.keep ?? allLabels;
  const colIdx = keep
    .map(lbl => allLabels.indexOf(lbl))
    .filter(i => i !== -1);
  const shownLabels = colIdx.map(i => allLabels[i]);

  return (
    <div className="football-player-table-wrap">
      <table
        className="football-player-table"
        style={{ minWidth: `calc(10rem + ${colIdx.length * 4}rem)` }}
      >
        <colgroup>
          <col className="football-player-number-column" />
          <col className="football-player-name-column" />
          {colIdx.map((_, index) => <col key={index} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Player</th>
            {shownLabels.map((lbl, i) => <th scope="col" key={i}>{lbl}</th>)}
          </tr>
        </thead>
        <tbody>
          {group.athletes.map((a, i) => (
            <tr key={a?.athlete?.id ?? i}>
              <td className="football-player-num">{formatJerseyNumber(a?.athlete?.jersey)}</td>
              <td className="football-player-name">{a?.athlete?.shortName ?? a?.athlete?.displayName ?? '?'}</td>
              {colIdx.map((si, j) => <td key={j}>{a?.stats?.[si] || '—'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// One tab per team, labelled with the team abbreviation (away first), like the hockey detail view.
const MAX_TAB_LABEL = 8;

export function getPlayerTabs(teams, game) {
  const entry = (side) => {
    const fromBoxscore = Array.isArray(teams) ? teams.find(t => t?.homeAway === side)?.team : null;
    const fromGame = side === 'away' ? game?.awayTeam : game?.homeTeam;
    const team = fromBoxscore ?? fromGame ?? null;
    const name = [
      fromBoxscore?.abbreviation, fromBoxscore?.shortDisplayName, fromBoxscore?.displayName,
      fromGame?.abbreviation, fromGame?.shortDisplayName, fromGame?.displayName,
    ].find(value => typeof value === 'string' && value.trim());
    return {
      key: `players-${side}`,
      label: (name ?? (side === 'away' ? 'Away' : 'Home')).trim().slice(0, MAX_TAB_LABEL),
      team,
    };
  };
  return [entry('away'), entry('home')];
}

function PlayerStats({ players, team }) {
  const teamData = Array.isArray(players) && team?.id != null
    ? players.find(p => p?.team?.id != null && String(p.team.id) === String(team.id))
    : null;
  const groups = PS_GROUPS
    .map(({ key, label }) => ({
      key,
      label,
      group: Array.isArray(teamData?.statistics)
        ? teamData.statistics.find(stat => stat?.name === key)
        : null,
    }))
    .filter(({ group }) => group?.athletes?.length);

  if (!groups.length) return <div className="detail-empty">No player stats available</div>;

  return (
    <div className="football-player-stat-groups">
      {groups.map(({ key, label, group }) => (
        <section key={key} className="football-player-stat-group">
          <h3 className="football-player-stat-title">{label}</h3>
          <PlayerStatTable group={{ ...group, name: key }} />
        </section>
      ))}
    </div>
  );
}

export function getFootballLastPlay(data) {
  const currentDrivePlay = data?.drives?.current?.plays?.at(-1) ?? null;
  if (currentDrivePlay?.text) return currentDrivePlay;

  const previousDrivePlay = data?.drives?.previous?.at(-1)?.plays?.at(-1) ?? null;
  if (previousDrivePlay?.text) return previousDrivePlay;

  return data?.scoringPlays?.at(-1) ?? null;
}

const FOOTBALL_TABS = [
  { key: 'scoring', label: 'Scoring' },
  { key: 'drives',  label: 'Drives' },
];
// Same order in every sport: away team, home team (box scores), then Team Stats.
const FOOTBALL_TEAM_STATS_TAB = { key: 'team', label: 'Team Stats' };

const hasTeamStats = teams => Array.isArray(teams) && teams.some(team =>
  Array.isArray(team?.statistics) && team.statistics.some(stat =>
    stat?.displayValue !== null && stat?.displayValue !== undefined && stat.displayValue !== ''
  )
);

const hasPlayerStats = (players, team) => {
  const teamData = Array.isArray(players) && team?.id != null
    ? players.find(player => player?.team?.id != null && String(player.team.id) === String(team.id))
    : null;
  return PS_GROUPS.some(({ key }) =>
    Array.isArray(teamData?.statistics) &&
    teamData.statistics.some(stat => stat?.name === key && stat.athletes?.length > 0)
  );
};

const FootballDetailContent = ({ data, game }) => {
  const teams = data?.boxscore?.teams;
  const detailState = data?.header?.competitions?.[0]?.status?.type?.state;
  const isPreGame = detailState ? detailState === 'pre' : isGameScheduled(game?.status);
  const [activeTab, setActiveTab] = useState('drives');
  const playerTabs = useMemo(
    () => isPreGame ? [] : getPlayerTabs(teams, game).filter(tab => hasPlayerStats(data?.boxscore?.players, tab.team)),
    [teams, game, data?.boxscore?.players, isPreGame],
  );
  const scoringTabs = Array.isArray(data?.scoringPlays) &&
    data.scoringPlays.some(play => play?.text || play?.scoringPlay)
    ? [FOOTBALL_TABS[0]]
    : [];
  const drives = data?.drives;
  const hasDriveData = drive =>
    (Array.isArray(drive?.plays) && drive.plays.length > 0) ||
    (typeof drive?.start?.text === 'string' && drive.start.text.trim().length > 0);
  const driveTabs = (hasDriveData(drives?.current) ||
    (Array.isArray(drives?.previous) && drives.previous.some(hasDriveData)))
    ? [FOOTBALL_TABS[1]]
    : [];
  const teamStatsTabs = !isPreGame && hasTeamStats(teams) ? [FOOTBALL_TEAM_STATS_TAB] : [];
  const tabs = [...scoringTabs, ...driveTabs, ...playerTabs, ...teamStatsTabs];
  const selectedTab = tabs.some(tab => tab.key === activeTab) ? activeTab : tabs[0]?.key;

  const isLive = detailState ? detailState === 'in' : (game?.status?.state === 'in');

  const lastPlay = useMemo(() => getFootballLastPlay(data), [data]);
  const lastPlayLogo = resolveTeamLogo(lastPlay, game);
  const lastPlayTime = lastPlay
    ? `${getPeriodLabel(game?.league, lastPlay.period?.number ?? 1, { short: true })} ${lastPlay.clock?.displayValue ?? ''}`.trim()
    : null;

  return (
    <>
      {isLive && <LastPlay logo={lastPlayLogo} time={lastPlayTime} text={lastPlay?.text} />}
      <LineScore scoring={data?.scoring} teams={teams} game={game} />
      <CurrentDriveVisual data={data} teams={teams} game={game} />
      {tabs.length > 0 && (
        <div className="detail-tabs" role="tablist" aria-label="Football game details">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selectedTab === key}
              className={`detail-tab${selectedTab === key ? ' detail-tab--active' : ''}`}
              onClick={() => setActiveTab(key)}
            >{label}</button>
          ))}
        </div>
      )}
      {selectedTab === 'scoring' && <ScoringPlays plays={data?.scoringPlays} game={game} />}
      {selectedTab === 'drives'  && <DrivesList drives={data?.drives} teams={teams} game={game} />}
      {selectedTab === 'team'    && <TeamStats teams={teams} game={game} gameInfo={data?.gameInfo} />}
      {playerTabs.map(({ key, team }) => selectedTab === key && (
        <PlayerStats key={key} players={data?.boxscore?.players} team={team} />
      ))}
    </>
  );
};

export default FootballDetailContent;
