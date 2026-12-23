import React from 'react';
import './DetailContent.css';

/**
 * Team stats as "away value | label | home value" rows, each with a split bar underneath.
 * Shared by all sports so their Team Stats tabs look alike.
 */

/** Non-negative finite number from an API value ("41-90" gives 41, junk gives 0). */
export function toBarNumber(value) {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Looks up a stat's displayValue by the first matching name; null when absent. */
export function findStat(team, ...names) {
  if (!Array.isArray(team?.statistics)) return null;
  for (const name of names) {
    const value = team.statistics.find(s => s?.name === name)?.displayValue;
    if (value !== undefined && value !== null && value !== '') return String(value);
  }
  return null;
}

/**
 * One row. `a` / `h` are the texts shown; `aBar` / `hBar` are the values the bar is drawn from
 * (default: the shown values), so "41-90" can be drawn from its percentage instead.
 */
export function buildStatRow(label, a, h, aBar = a, hBar = h) {
  const an = toBarNumber(aBar);
  const hn = toBarNumber(hBar);
  const total = an + hn || 1;
  return {
    label,
    a: a ?? '—',
    h: h ?? '—',
    aPct: (an / total) * 100,
    hPct: (hn / total) * 100,
  };
}

export default function TeamStatBars({ away, home, rows, groups }) {
  const statGroups = Array.isArray(groups) ? groups : [{ rows }];

  return (
    <div className="team-stats">
      <div className="stat-row">
        <span className="stat-row-away">{away?.team?.abbreviation}</span>
        <span className="stat-row-label"></span>
        <span className="stat-row-home">{home?.team?.abbreviation}</span>
      </div>
      {statGroups.flatMap((group, groupIndex) => [
        group.label && (
          <h3 className="team-stats-group-title" key={`group-${groupIndex}`}>
            {group.label}
          </h3>
        ),
        ...(group.rows ?? []).map(r => (
          <React.Fragment key={`${groupIndex}-${r.label}`}>
            <div className="stat-row">
              <span className="stat-row-away">{r.a}</span>
              <span className="stat-row-label">{r.label}</span>
              <span className="stat-row-home">{r.h}</span>
            </div>
            <div className="stat-bar-wrap">
              <div className="stat-bar-away" style={{ width: `${r.aPct}%` }} />
              <div className="stat-bar-home" style={{ width: `${r.hPct}%` }} />
            </div>
          </React.Fragment>
        )),
      ])}
    </div>
  );
}
