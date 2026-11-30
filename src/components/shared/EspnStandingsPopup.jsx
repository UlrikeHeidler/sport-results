import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchEspnStandings } from '../../services/espnStandings';
import './EspnStandingsPopup.css';

const formatPercentage = value => (
  value == null || !Number.isFinite(value) ? '—' : value.toFixed(3).replace(/^0/, '')
);

const formatGamesBehind = value => (
  value == null || !Number.isFinite(value) ? '—' : value === 0 ? '—' : value.toString()
);

const EspnStandingsPopup = ({ game, onClose }) => {
  const [groups, setGroups] = useState([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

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
  }, [game]);

  const headingId = `standings-title-${game.id}`;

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
        onClick={event => event.stopPropagation()}
      >
        <button className="standings-close-btn" type="button" onClick={onClose} aria-label="Close standings">
          ×
        </button>
        <h2 id={headingId}>Standings</h2>
        {isLoading && <p role="status">Loading standings…</p>}
        {error && <p className="standings-error" role="alert">{error}</p>}
        {!isLoading && !error && groups.length === 0 && <p>No standings available.</p>}
        {!isLoading && !error && groups.map(group => (
          <div className="standings-group" key={group.id}>
            <h3>{group.name}</h3>
            <div className="standings-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Team</th>
                    <th scope="col">W</th>
                    {group.tableFormat === 'points' && <th scope="col">D</th>}
                    <th scope="col">L</th>
                    {group.tableFormat === 'points' ? (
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
                  {group.rows.map(row => (
                    <tr className={row.isMatchupTeam ? 'standings-matchup-team' : ''} key={row.id}>
                      <td>{row.rank}</td>
                      <th scope="row">{row.name}</th>
                      <td>{row.wins ?? '—'}</td>
                      {group.tableFormat === 'points' && <td>{row.draws ?? '—'}</td>}
                      <td>{row.losses ?? '—'}</td>
                      {group.tableFormat === 'points' ? (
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
            </div>
          </div>
        ))}
      </section>
    </div>,
    document.body,
  );
};

export default EspnStandingsPopup;
