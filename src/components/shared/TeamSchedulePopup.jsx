import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchTeamSchedule } from '../../services/teamSchedule';
import { getLeagueColors } from '../../services/gameUtils';
import { LEAGUE_INFO } from '../../config/constants';
import { isAbortError } from '../../utils/errors';
// Reuses the backdrop, dialog frame, header and close button of the standings popup.
import './EspnStandingsPopup.css';
import './TeamSchedulePopup.css';

const getFocusable = container => Array.from(
  container.querySelectorAll('button, [href], input, select, textarea, [tabindex]'),
).filter(element => element.tabIndex >= 0 && !element.disabled);

const leagueLabel = league => LEAGUE_INFO[league]?.name ?? String(league).toUpperCase();

const formatDate = (timestamp, withTime) => {
  const date = new Date(timestamp);
  const options = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  };
  return date.toLocaleString(undefined, options);
};

const GameRow = ({ game, colorCoding }) => {
  const colors = getLeagueColors(game.league);
  const upcoming = !game.completed;
  const score = game.score ? `${game.score.own} – ${game.score.opponent}` : null;
  return (
    <li className="team-schedule-row">
      <span
        className="team-schedule-league"
        style={colorCoding ? { backgroundColor: colors.primary, color: 'white' } : undefined}
      >
        {leagueLabel(game.league)}
      </span>
      <span className="team-schedule-date">
        {formatDate(game.date, upcoming)}
      </span>
      <span className="team-schedule-opponent">
        <span className="team-schedule-venue" title={game.isHome ? 'Home' : 'Away'}>{game.isHome ? 'vs' : '@'}</span>
        {game.opponent.logo && (
          <img
            src={game.opponent.logo}
            alt=""
            width="22"
            height="22"
            loading="lazy"
            decoding="async"
            onError={event => { event.target.style.display = 'none'; }}
          />
        )}
        <span className="team-schedule-opponent-name" title={game.opponent.name}>{game.opponent.name}</span>
      </span>
      <span className="team-schedule-outcome">
        {game.state === 'in' && <span className="team-schedule-live">LIVE{game.detail ? ` · ${game.detail}` : ''}</span>}
        {score && (
          <span className={`team-schedule-score${game.result ? ` team-schedule-score--${game.result}` : ''}`}>
            {game.result && <span className="team-schedule-result">{game.result}</span>}
            {score}
          </span>
        )}
      </span>
    </li>
  );
};

const GameList = ({ title, games, emptyText, colorCoding }) => (
  <section className="team-schedule-section" aria-label={title}>
    <h3>{title}</h3>
    {games.length === 0
      ? <p className="team-schedule-empty">{emptyText}</p>
      : <ul className="team-schedule-list">{games.map(game => <GameRow key={game.key} game={game} colorCoding={colorCoding} />)}</ul>}
  </section>
);

const TeamSchedulePopup = ({ team, league, colorCoding = true, onClose }) => {
  const [schedule, setSchedule] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setSchedule(null);
    setError('');

    fetchTeamSchedule({ league, teamId: team?.id }, { signal: controller.signal })
      .then(result => { if (active) setSchedule(result); })
      .catch(requestError => {
        if (!active || isAbortError(requestError)) return;
        setError(requestError instanceof Error ? requestError.message : 'The schedule could not be loaded.');
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [league, team?.id, attempt]);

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
    const handleKeyDown = (event) => {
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

  const headingId = `team-schedule-title-${team?.id}`;
  const teamName = team?.displayName || team?.name || 'Team';
  const isLoading = !schedule && !error;

  return createPortal(
    <div
      className="standings-modal-backdrop"
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="standings-modal team-schedule-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        ref={dialogRef}
        onClick={event => event.stopPropagation()}
      >
        <header className="standings-header">
          <div className="standings-heading team-schedule-heading">
            {team?.logo && <img src={team.logo} alt="" width="36" height="36" decoding="async" onError={event => { event.target.style.display = 'none'; }} />}
            <div>
              <h2 id={headingId}>{teamName}</h2>
              <p className="standings-subtitle">Recent results and upcoming games</p>
            </div>
          </div>
          <button className="standings-close-btn" type="button" onClick={onClose} aria-label="Close schedule">
            ×
          </button>
        </header>

        <div className="standings-body team-schedule-body" aria-busy={isLoading}>
          {isLoading && <p className="team-schedule-status" role="status">Loading schedule…</p>}
          {error && (
            <div className="team-schedule-status" role="alert">
              <p>{error}</p>
              <button type="button" className="team-schedule-retry" onClick={() => setAttempt(value => value + 1)}>Try again</button>
            </div>
          )}
          {schedule && (
            <>
              {schedule.failedLeagues.length > 0 && (
                <p className="team-schedule-notice" role="status">
                  Games in {schedule.failedLeagues.map(leagueLabel).join(', ')} could not be loaded.
                </p>
              )}
              <GameList title="Last results" games={schedule.recent} emptyText="No finished games found." colorCoding={colorCoding} />
              <GameList title="Next games" games={schedule.upcoming} emptyText="No upcoming games scheduled." colorCoding={colorCoding} />
            </>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
};

export default TeamSchedulePopup;
