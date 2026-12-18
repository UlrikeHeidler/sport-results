import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchEspnStandings } from '../../services/espnStandings';
import { canShowRankings, fetchEspnRankings } from '../../services/espnRankings';
import { LEAGUE_INFO } from '../../config/constants';
import { isPlayoffSeasonType } from '../../utils/gameHelpers';
import './EspnStandingsPopup.css';

const SKELETON_ROWS = 8;
const RANKINGS_PANEL_ID = '__rankings';

const formatPercentage = value => (
  value == null || !Number.isFinite(value) ? '—' : value.toFixed(3).replace(/^0/, '')
);

const formatGamesBehind = value => (
  value == null || !Number.isFinite(value) ? '—' : value === 0 ? '—' : value.toString()
);

const formatGoalDifference = value => {
  if (value == null || !Number.isFinite(value)) return '—';
  return value > 0 ? `+${value}` : String(value);
};

// How a team moved since the previous poll. A positive change means it moved up.
const getRankChange = row => {
  if (row.previousRank == null) return { kind: 'new', label: 'NEW', description: 'New in the poll' };
  const change = row.previousRank - row.rank;
  if (change > 0) return { kind: 'up', label: `▲${change}`, description: `Up ${change}` };
  if (change < 0) return { kind: 'down', label: `▼${-change}`, description: `Down ${-change}` };
  return { kind: 'same', label: '—', description: 'No change' };
};

const getErrorMessage = error => (error instanceof Error ? error.message : 'Unable to load standings.');

const isAbortError = error => error?.name === 'AbortError';

const getFocusable = container => Array.from(
  container.querySelectorAll('button, [href], input, select, textarea, [tabindex]'),
).filter(element => element.tabIndex >= 0 && !element.disabled);

const TeamCell = ({ row }) => (
  <th scope="row" className="standings-team">
    <span className="standings-team-cell">
      {row.logo && (
        <img
          className="standings-team-logo"
          src={row.logo}
          alt=""
          width="20"
          height="20"
          loading="lazy"
          onError={event => { event.currentTarget.style.display = 'none'; }}
        />
      )}
      <span className="standings-team-name">{row.name}</span>
      {row.abbreviation && row.abbreviation !== row.name && (
        <span className="standings-team-abbr" aria-hidden="true">{row.abbreviation}</span>
      )}
    </span>
  </th>
);

const RankingsTable = ({ poll }) => {
  const showRecord = poll.rows.some(row => row.record);
  const showPoints = poll.rows.some(row => row.points != null);
  const showChange = poll.rows.some(row => row.previousRank != null);

  return (
    <table className="standings-table standings-table--rankings">
      <thead>
        <tr>
          <th scope="col" className="standings-rank">#</th>
          <th scope="col" className="standings-team">Team</th>
          {showRecord && <th scope="col">Record</th>}
          {showPoints && <th scope="col">Pts</th>}
          {showChange && <th scope="col" title="Change since the last poll" aria-label="Change since the last poll">Chg</th>}
        </tr>
      </thead>
      <tbody>
        {poll.rows.map(row => {
          const change = getRankChange(row);
          return (
            <tr
              className={row.isMatchupTeam ? 'standings-matchup-team' : ''}
              aria-current={row.isMatchupTeam ? 'true' : undefined}
              key={row.id}
            >
              <td className="standings-rank">{row.rank}</td>
              <TeamCell row={row} />
              {showRecord && <td>{row.record ?? '—'}</td>}
              {showPoints && <td>{row.points ?? '—'}</td>}
              {showChange && (
                <td className={`standings-change standings-change--${change.kind}`}>
                  <span aria-label={change.description} title={change.description}>{change.label}</span>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

const EspnStandingsPopup = ({ game, onClose }) => {
  const [groups, setGroups] = useState([]);
  const [polls, setPolls] = useState([]);
  const [error, setError] = useState('');
  const [standingsNotice, setStandingsNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [activePanelId, setActivePanelId] = useState(null);
  const [activePollId, setActivePollId] = useState(null);
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const { signal } = controller;

    setIsLoading(true);
    setError('');
    setStandingsNotice('');

    // A broken rankings request must never hide the standings, and the other way round.
    const standingsRequest = fetchEspnStandings(game, { signal }).then(
      result => ({ groups: result, message: '' }),
      requestError => {
        if (isAbortError(requestError)) throw requestError;
        return { groups: [], message: getErrorMessage(requestError) };
      },
    );
    const rankingsRequest = (canShowRankings(game) ? fetchEspnRankings(game, { signal }) : Promise.resolve([]))
      .catch(requestError => {
        if (isAbortError(requestError)) throw requestError;
        return [];
      });

    Promise.all([standingsRequest, rankingsRequest])
      .then(([standings, rankings]) => {
        if (!active) return;
        setGroups(standings.groups);
        setPolls(rankings);
        // With rankings to show, a standings failure becomes a notice instead of blocking the popup.
        setError(rankings.length > 0 ? '' : standings.message);
        setStandingsNotice(rankings.length > 0 ? standings.message : '');
      })
      .catch(() => {
        // Only aborted requests get here, and the popup is already gone or reloading.
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [game, attempt]);

  // Move focus into the dialog on open and give it back to the opener on close.
  useEffect(() => {
    const opener = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus();
    };
  }, []);

  // Escape closes the popup; Tab stays inside it.
  useEffect(() => {
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const dialog = dialogRef.current;
      const focusable = getFocusable(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (!dialog.contains(current)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && (current === first || current === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // One tab per conference/division group, plus one for the polls when a team is ranked.
  const panels = [
    ...groups.map(group => ({ id: group.id, label: group.name })),
    ...(polls.length > 0 ? [{ id: RANKINGS_PANEL_ID, label: 'Rankings' }] : []),
  ];
  const currentPanelId = panels.some(panel => panel.id === activePanelId) ? activePanelId : panels[0]?.id;
  const isRankingsActive = currentPanelId === RANKINGS_PANEL_ID;
  const activeGroup = isRankingsActive ? undefined : groups.find(group => group.id === currentPanelId);
  const activePoll = polls.find(poll => poll.id === activePollId) ?? polls[0];

  // Bring the matchup teams into view in long tables.
  useEffect(() => {
    if (isLoading || error) return;
    bodyRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'center' });
  }, [isLoading, error, currentPanelId, activePollId]);

  const headingId = `standings-title-${game.id}`;
  const panelId = `${headingId}-panel`;
  const tabId = panel => `${headingId}-tab-${panel.id}`;
  const currentPanel = panels.find(panel => panel.id === currentPanelId);

  const leagueName = LEAGUE_INFO[String(game.league ?? '').toLowerCase()]?.fullName ?? game.league;
  const matchup = game.awayTeam?.name && game.homeTeam?.name
    ? `${game.awayTeam.name} vs ${game.homeTeam.name}`
    : null;

  const handleTabKeyDown = event => {
    const index = panels.indexOf(currentPanel);
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % panels.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + panels.length) % panels.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = panels.length - 1;
    else return;

    event.preventDefault();
    setActivePanelId(panels[next].id);
    document.getElementById(tabId(panels[next]))?.focus();
  };

  // 'points' = soccer (W D L PTS), 'hockey' = W L OTL PTS, anything else is a win-loss table.
  const isPoints = activeGroup?.tableFormat === 'points';
  const isHockey = activeGroup?.tableFormat === 'hockey';
  const hasPoints = isPoints || isHockey;
  const isRecord = Boolean(activeGroup) && !hasPoints;
  // The rows of the shown table; empty when there is none (loading, error or the rankings tab).
  const activeRows = Array.isArray(activeGroup?.rows) ? activeGroup.rows : [];
  // Only show these columns when ESPN actually sent the numbers for this table.
  const showGamesPlayed = hasPoints && activeRows.some(row => row.gamesPlayed != null);
  const showOvertimeLosses = isHockey && activeRows.some(row => row.overtimeLosses != null);
  const showGoalDifference = isPoints && activeRows.some(row => row.goalDifference != null);
  const showPercentage = isRecord && activeRows.some(row => row.winPercentage != null);
  const showGamesBehind = isRecord && activeRows.some(row => row.gamesBehind != null);
  // Qualification and relegation zones, one legend entry per description in table order.
  const zones = [...new Map(activeRows.filter(row => row.note).map(row => [row.note.description, row.note])).values()];
  const showZones = zones.length > 0;
  const hasTabs = panels.length > 1;
  const showTabs = !isLoading && !error && hasTabs;
  const showBody = !isLoading && !error;

  return createPortal(
    <div
      className="standings-modal-backdrop"
      onClick={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="standings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        ref={dialogRef}
        onClick={event => event.stopPropagation()}
      >
        <header className="standings-header">
          <div className="standings-heading">
            <h2 id={headingId}>Standings</h2>
            {(leagueName || matchup) && (
              <p className="standings-subtitle">
                {leagueName && <span className="standings-league">{leagueName}</span>}
                {matchup && <span className="standings-matchup">{matchup}</span>}
              </p>
            )}
            {isPlayoffSeasonType(game.seasonType) && (
              <p className="standings-playoff-note">
                Regular-season standings. The playoffs are under way.
              </p>
            )}
          </div>
          <button className="standings-close-btn" type="button" onClick={onClose} aria-label="Close standings">
            ×
          </button>
        </header>

        {showTabs && (
          <div className="standings-tabs" role="tablist" aria-label="Standings groups" onKeyDown={handleTabKeyDown}>
            {panels.map(panel => {
              const selected = panel.id === currentPanelId;
              return (
                <button
                  key={panel.id}
                  id={tabId(panel)}
                  type="button"
                  role="tab"
                  className={`standings-tab${selected ? ' standings-tab--active' : ''}`}
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActivePanelId(panel.id)}
                >
                  {panel.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="standings-body" ref={bodyRef}>
          {isLoading && (
            <div role="status" className="standings-loading">
              <span className="standings-sr-only">Loading standings…</span>
              <div className="standings-skeleton" aria-hidden="true">
                {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <span className="standings-skeleton-row" key={index} />
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="standings-error-block">
              <p className="standings-error" role="alert">{error}</p>
              <button className="standings-retry-btn" type="button" onClick={() => setAttempt(count => count + 1)}>
                Try again
              </button>
            </div>
          )}

          {showBody && standingsNotice && (
            <p className="standings-error standings-notice">
              Standings are unavailable right now ({standingsNotice}).{' '}
              <button className="standings-notice-retry" type="button" onClick={() => setAttempt(count => count + 1)}>
                Try again
              </button>
            </p>
          )}

          {showBody && panels.length === 0 && <p>No standings available.</p>}

          {showBody && activeGroup && (
            <div
              className="standings-group"
              id={panelId}
              role={hasTabs ? 'tabpanel' : undefined}
              aria-labelledby={hasTabs ? tabId(currentPanel) : undefined}
            >
              <h3 className={hasTabs ? 'standings-sr-only' : undefined}>{activeGroup.name}</h3>
              <table className={`standings-table${showZones ? ' standings-table--zones' : ''}`}>
                <thead>
                  <tr>
                    <th scope="col" className="standings-rank">#</th>
                    <th scope="col" className="standings-team">Team</th>
                    {showGamesPlayed && <th scope="col" title="Games played" aria-label="Games played">GP</th>}
                    <th scope="col">W</th>
                    {isPoints && <th scope="col">D</th>}
                    <th scope="col">L</th>
                    {showOvertimeLosses && <th scope="col" title="Overtime losses" aria-label="Overtime losses">OTL</th>}
                    {showGoalDifference && <th scope="col" title="Goal difference" aria-label="Goal difference">+/-</th>}
                    {hasPoints && <th scope="col">PTS</th>}
                    {showPercentage && <th scope="col">PCT</th>}
                    {showGamesBehind && <th scope="col">GB</th>}
                  </tr>
                </thead>
                <tbody>
                  {activeRows.map(row => (
                    <tr
                      className={row.isMatchupTeam ? 'standings-matchup-team' : ''}
                      aria-current={row.isMatchupTeam ? 'true' : undefined}
                      key={row.id}
                    >
                      <td className="standings-rank">
                        {showZones ? (
                          <span className="standings-rank-cell">
                            {row.note ? (
                              <span
                                className="standings-zone-dot"
                                role="img"
                                aria-label={row.note.description}
                                title={row.note.description}
                                style={{ backgroundColor: row.note.color }}
                              />
                            ) : (
                              <span className="standings-zone-dot standings-zone-dot--empty" aria-hidden="true" />
                            )}
                            {row.rank}
                          </span>
                        ) : row.rank}
                      </td>
                      <TeamCell row={row} />
                      {showGamesPlayed && <td>{row.gamesPlayed ?? '—'}</td>}
                      <td>{row.wins ?? '—'}</td>
                      {isPoints && <td>{row.draws ?? '—'}</td>}
                      <td>{row.losses ?? '—'}</td>
                      {showOvertimeLosses && <td>{row.overtimeLosses ?? '—'}</td>}
                      {showGoalDifference && <td>{formatGoalDifference(row.goalDifference)}</td>}
                      {hasPoints && <td>{row.points ?? '—'}</td>}
                      {showPercentage && <td>{formatPercentage(row.winPercentage)}</td>}
                      {showGamesBehind && <td>{formatGamesBehind(row.gamesBehind)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {showZones && (
                <ul className="standings-legend" aria-label="Table zones">
                  {zones.map(zone => (
                    <li className="standings-legend-item" key={zone.description}>
                      <span
                        className="standings-legend-swatch"
                        aria-hidden="true"
                        style={{ backgroundColor: zone.color }}
                      />
                      {zone.description}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {showBody && isRankingsActive && activePoll && (
            <div
              className="standings-group"
              id={panelId}
              role={hasTabs ? 'tabpanel' : undefined}
              aria-labelledby={hasTabs ? tabId(currentPanel) : undefined}
            >
              <h3 className={hasTabs ? 'standings-sr-only' : undefined}>{activePoll.name}</h3>
              {polls.length > 1 && (
                <div className="standings-polls" role="group" aria-label="Poll">
                  {polls.map(poll => (
                    <button
                      key={poll.id}
                      type="button"
                      className={`standings-poll-btn${poll.id === activePoll.id ? ' standings-poll-btn--active' : ''}`}
                      aria-pressed={poll.id === activePoll.id}
                      onClick={() => setActivePollId(poll.id)}
                    >
                      {poll.shortName}
                    </button>
                  ))}
                </div>
              )}
              <RankingsTable poll={activePoll} />
            </div>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
};

export default EspnStandingsPopup;
