import { useEffect, useState } from 'react';
import { canShowTeamSchedule, fetchTeamSchedule } from '../../services/teamSchedule';

const formatGameDate = date => {
  if (!Number.isFinite(date)) return null;
  const gameDate = new Date(date);
  if (Number.isNaN(gameDate.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit' }).format(gameDate);
};

const getTeamKey = team => String(team?.id ?? '');
const getContextKey = game =>
  `${game.league}:${game.id}:${getTeamKey(game.homeTeam)}:${getTeamKey(game.awayTeam)}`;

const loadRecentForm = async (league, teamId, signal) => {
  if (!canShowTeamSchedule(league, teamId)) return { recent: [], available: false };
  const schedule = await fetchTeamSchedule({ league, teamId }, { signal });
  return { recent: schedule.recent, available: true };
};

const ResultChip = ({ game }) => {
  const result = ['W', 'L', 'D'].includes(game.result) ? game.result : '—';
  const gameDate = formatGameDate(game.date);
  const resultLabel = result === '—'
    ? 'Result unavailable'
    : result === 'W'
      ? 'Win'
      : result === 'L'
        ? 'Loss'
        : 'Draw';
  return (
    <li
      className={`pregame-form-result${result !== '—' ? ` pregame-form-result--${result.toLowerCase()}` : ''}`}
      aria-label={`${resultLabel} ${game.isHome ? 'against' : 'at'} ${game.opponent.name}${game.score ? `, ${game.score.own} to ${game.score.opponent}` : ''}`}
      title={`${resultLabel} ${game.isHome ? 'vs' : '@'} ${game.opponent.name}${game.score ? ` · ${game.score.own}–${game.score.opponent}` : ''}`}
    >
      <span className="pregame-form-opponent" aria-hidden="true">
        {game.opponent.logo ? (
          <img
            src={game.opponent.logo}
            alt=""
            width="28"
            height="28"
            loading="lazy"
            decoding="async"
            onError={event => {
              event.currentTarget.style.display = 'none';
              event.currentTarget.nextElementSibling.style.display = 'inline-flex';
            }}
          />
        ) : null}
        <span
          className="pregame-form-opponent-fallback"
          style={game.opponent.logo ? undefined : { display: 'inline-flex' }}
        >
          {game.opponent.abbreviation || game.opponent.name}
        </span>
      </span>
      <span className="pregame-form-venue">{game.isHome ? 'vs' : '@'}</span>
      {game.score && (
        <span className="pregame-form-score">{game.score.own}–{game.score.opponent}</span>
      )}
      {gameDate && (
        <time className="pregame-form-date" dateTime={new Date(game.date).toISOString()}>
          {gameDate}
        </time>
      )}
    </li>
  );
};

const TeamContext = ({ team, label, recent, available, failed, loading }) => (
  <section className="pregame-team" aria-label={`${label} pre-game context`}>
    <div className="pregame-team-heading">
      {team.logo && (
        <img
          className="pregame-team-logo"
          src={team.logo}
          alt=""
          width="36"
          height="36"
          loading="lazy"
          decoding="async"
          onError={event => { event.currentTarget.style.display = 'none'; }}
        />
      )}
      <div className="pregame-team-identity">
        <span className="pregame-team-side">{label}</span>
        <h3>{team.name}</h3>
        <div className="pregame-team-stats">
          {team.record && <span className="pregame-team-record">{team.record}</span>}
          {Number.isInteger(team.ranking) && team.ranking > 0 && team.ranking < 26 && (
            <span className="pregame-team-ranking">Rank #{team.ranking}</span>
          )}
        </div>
      </div>
    </div>
    <div className="pregame-form">
      <h4>Recent form <span>Last 5</span></h4>
      {loading ? null : !available ? (
        <p className="pregame-form-empty">
          {failed ? 'Recent form could not be loaded.' : 'Recent form unavailable for this league.'}
        </p>
      ) : recent.length > 0 ? (
        <ol className="pregame-form-list">
          {recent.map(game => <ResultChip key={game.key} game={game} />)}
        </ol>
      ) : (
        <p className="pregame-form-empty">No recent results available.</p>
      )}
    </div>
  </section>
);

const PregameContext = ({ game }) => {
  const [snapshot, setSnapshot] = useState(null);
  const contextKey = getContextKey(game);
  const homeId = getTeamKey(game.homeTeam);
  const awayId = getTeamKey(game.awayTeam);

  useEffect(() => {
    if (!homeId || !awayId) {
      setSnapshot({
        key: contextKey,
        loading: false,
        home: { recent: [], available: false, failed: false },
        away: { recent: [], available: false, failed: false },
      });
      return undefined;
    }

    const controller = new AbortController();
    setSnapshot({ key: contextKey, loading: true, home: null, away: null });

    Promise.allSettled([
      loadRecentForm(game.league, homeId, controller.signal),
      loadRecentForm(game.league, awayId, controller.signal),
    ]).then(([homeResult, awayResult]) => {
      if (controller.signal.aborted) return;
      setSnapshot({
        key: contextKey,
        loading: false,
        home: homeResult.status === 'fulfilled'
          ? homeResult.value
          : { recent: [], available: false, failed: true },
        away: awayResult.status === 'fulfilled'
          ? awayResult.value
          : { recent: [], available: false, failed: true },
      });
    });

    return () => controller.abort();
  }, [awayId, contextKey, game.league, homeId]);

  const currentSnapshot = snapshot?.key === contextKey ? snapshot : null;
  const isLoading = !currentSnapshot || currentSnapshot.loading;
  const homeForm = currentSnapshot?.home ?? { recent: [], available: true };
  const awayForm = currentSnapshot?.away ?? { recent: [], available: true };

  return (
    <section className="pregame-context" aria-label="Pre-game context" aria-busy={currentSnapshot?.loading === true}>
      <h2>Pre-game context</h2>
      {isLoading && <p className="pregame-context-loading" role="status">Loading recent form…</p>}
      <div className="pregame-context-teams">
        <TeamContext
          team={game.awayTeam}
          label="Away team"
          recent={awayForm.recent}
          available={awayForm.available}
          failed={awayForm.failed}
          loading={isLoading}
        />
        <TeamContext
          team={game.homeTeam}
          label="Home team"
          recent={homeForm.recent}
          available={homeForm.available}
          failed={homeForm.failed}
          loading={isLoading}
        />
      </div>
    </section>
  );
};

export default PregameContext;
