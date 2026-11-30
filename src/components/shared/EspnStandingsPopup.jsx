import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchEspnStandings } from '../../services/espnStandings';
import { LEAGUE_INFO } from '../../config/constants';
import './EspnStandingsPopup.css';

const SKELETON_ROWS = 8;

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

const getFocusable = container => Array.from(
  container.querySelectorAll('button, [href], input, select, textarea, [tabindex]'),
).filter(element => element.tabIndex >= 0 && !element.disabled);

const EspnStandingsPopup = ({ game, onClose }) => {
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [activeGroupId, setActiveGroupId] = useState(null);
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setIsLoading(true);
    setError('');

    fetchEspnStandings(game, { signal: controller.signal })
      .then(result => {
        if (active) setGroups(result);
      })
      .catch(requestError => {
        if (active && requestError?.name !== 'AbortError') {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load standings.');
        }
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

  const activeGroup = groups.find(group => group.id === activeGroupId) ?? groups[0];

  // Bring the matchup teams into view in long tables.
  useEffect(() => {
    if (isLoading || error) return;
    bodyRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'center' });
  }, [isLoading, error, activeGroup]);

  const headingId = `standings-title-${game.id}`;
  const panelId = `${headingId}-panel`;
  const tabId = group => `${headingId}-tab-${group.id}`;

  const leagueName = LEAGUE_INFO[String(game.league ?? '').toLowerCase()]?.fullName ?? game.league;
  const matchup = game.awayTeam?.name && game.homeTeam?.name
    ? `${game.awayTeam.name} vs ${game.homeTeam.name}`
    : null;

  const handleTabKeyDown = event => {
    const index = groups.indexOf(activeGroup);
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % groups.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + groups.length) % groups.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = groups.length - 1;
    else return;

    event.preventDefault();
    setActiveGroupId(groups[next].id);
    document.getElementById(tabId(groups[next]))?.focus();
  };

  const isPoints = activeGroup?.tableFormat === 'points';
  // Only show these columns when ESPN actually sent the numbers for this table.
  const showGamesPlayed = isPoints && activeGroup.rows.some(row => row.gamesPlayed != null);
  const showGoalDifference = isPoints && activeGroup.rows.some(row => row.goalDifference != null);
  // Qualification and relegation zones, one legend entry per description in table order.
  const zones = activeGroup
    ? [...new Map(activeGroup.rows.filter(row => row.note).map(row => [row.note.description, row.note])).values()]
    : [];
  const showZones = zones.length > 0;
  const showTabs = !isLoading && !error && groups.length > 1;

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
          </div>
          <button className="standings-close-btn" type="button" onClick={onClose} aria-label="Close standings">
            ×
          </button>
        </header>

        {showTabs && (
          <div className="standings-tabs" role="tablist" aria-label="Standings groups" onKeyDown={handleTabKeyDown}>
            {groups.map(group => {
              const selected = group.id === activeGroup.id;
              return (
                <button
                  key={group.id}
                  id={tabId(group)}
                  type="button"
                  role="tab"
                  className={`standings-tab${selected ? ' standings-tab--active' : ''}`}
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveGroupId(group.id)}
                >
                  {group.name}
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

          {!isLoading && !error && groups.length === 0 && <p>No standings available.</p>}

          {!isLoading && !error && activeGroup && (
            <div
              className="standings-group"
              id={panelId}
              role={groups.length > 1 ? 'tabpanel' : undefined}
              aria-labelledby={groups.length > 1 ? tabId(activeGroup) : undefined}
            >
              <h3 className={groups.length > 1 ? 'standings-sr-only' : undefined}>{activeGroup.name}</h3>
              <table className={`standings-table${showZones ? ' standings-table--zones' : ''}`}>
                <thead>
                  <tr>
                    <th scope="col" className="standings-rank">#</th>
                    <th scope="col" className="standings-team">Team</th>
                    {showGamesPlayed && <th scope="col" title="Games played" aria-label="Games played">GP</th>}
                    <th scope="col">W</th>
                    {isPoints && <th scope="col">D</th>}
                    <th scope="col">L</th>
                    {showGoalDifference && <th scope="col" title="Goal difference" aria-label="Goal difference">+/-</th>}
                    {isPoints ? (
                      <th scope="col">PTS</th>
                    ) : (
                      <>
                        <th scope="col">PCT</th>
                        <th scope="col">GB</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {activeGroup.rows.map(row => (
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
                      {showGamesPlayed && <td>{row.gamesPlayed ?? '—'}</td>}
                      <td>{row.wins ?? '—'}</td>
                      {isPoints && <td>{row.draws ?? '—'}</td>}
                      <td>{row.losses ?? '—'}</td>
                      {showGoalDifference && <td>{formatGoalDifference(row.goalDifference)}</td>}
                      {isPoints ? (
                        <td>{row.points ?? '—'}</td>
                      ) : (
                        <>
                          <td>{formatPercentage(row.winPercentage)}</td>
                          <td>{formatGamesBehind(row.gamesBehind)}</td>
                        </>
                      )}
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
        </div>
      </section>
    </div>,
    document.body,
  );
};

export default EspnStandingsPopup;
