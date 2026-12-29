import { useEffect, useState } from 'react';
import { canShowTeamSchedule, fetchTeamSchedule } from '../../services/teamSchedule';
import { getLeagueSport } from '../../config/constants';

const formatGameDate = date => {
  if (!Number.isFinite(date)) return null;
  const gameDate = new Date(date);
  if (Number.isNaN(gameDate.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit' }).format(gameDate);
};

const getTeamKey = team => String(team?.id ?? '');
const SEASON_STATS_BY_SPORT = {
  Baseball: [
    { names: ['battingAverage', 'avg'], label: 'Batting average', group: 'batting' },
    { names: ['OPS'], label: 'OPS', group: 'batting' },
    { names: ['runs'], label: 'Runs', group: 'batting' },
    { names: ['homeRuns'], label: 'Home runs', group: 'batting' },
    { names: ['ERA', 'era', 'earnedRunAverage'], label: 'Team ERA', group: 'pitching' },
    { names: ['WHIP', 'whip'], label: 'Team WHIP', group: 'pitching' },
  ],
  Basketball: [
    { names: ['avgPoints', 'pointsPerGame'], label: 'Points / game' },
    { names: ['avgPointsAgainst'], label: 'Points allowed / game' },
    { names: ['avgRebounds', 'reboundsPerGame'], label: 'Rebounds / game' },
    { names: ['avgAssists', 'assistsPerGame'], label: 'Assists / game' },
    { names: ['fieldGoalPct'], label: 'Field goal %', percent: true },
    { names: ['threePointFieldGoalPct'], label: '3-point %', percent: true },
    { names: ['freeThrowPct'], label: 'Free throw %', percent: true },
    { names: ['streak'], label: 'Current streak', text: true },
    { names: ['Last Ten Games'], label: 'Last 10', text: true },
  ],
  Football: [
    { names: ['totalPointsPerGame'], label: 'Points / game' },
    { names: ['totalPointsPerGameAllowed'], label: 'Points allowed / game' },
    { names: ['yardsPerGame'], label: 'Yards / game' },
    { names: ['passingYardsPerGame'], label: 'Passing yards / game' },
    { names: ['rushingYardsPerGame'], label: 'Rushing yards / game' },
  ],
  Hockey: [
    { names: ['avgGoals'], label: 'Goals / game' },
    { names: ['avgGoalsAgainst'], label: 'Goals against / game' },
    { names: ['avgShots'], label: 'Shots / game' },
    { names: ['avgShotsAgainst'], label: 'Shots against / game' },
    { names: ['powerPlayPct'], label: 'Power play', percent: true },
    { names: ['penaltyKillPct'], label: 'Penalty kill', percent: true },
    { names: ['penaltyMinutes'], label: 'Penalty minutes' },
  ],
  Soccer: [
    { names: ['avgGoals', 'goalsPerGame'], label: 'Goals / game' },
    { names: ['avgGoalsAgainst', 'goalsAgainstPerGame'], label: 'Goals against / game' },
    { names: ['totalGoals'], label: 'Goals' },
    { names: ['goalsConceded'], label: 'Goals conceded' },
    { names: ['goalDifference'], label: 'Goal difference' },
    { names: ['goalAssists'], label: 'Assists' },
  ],
};

const getSeasonStats = (team, league) => {
  if (!Array.isArray(team?.statistics)) return [];
  const definitions = SEASON_STATS_BY_SPORT[getLeagueSport(league)] ?? [];
  return definitions.flatMap(({ names, label, percent, text, group }) => {
    const stats = group
      ? team.statistics.find(stat => stat?.name === group)?.stats
      : team.statistics;
    if (!Array.isArray(stats)) return [];
    const rawValue = stats.find(stat => names.includes(stat?.name))?.displayValue;
    if ((typeof rawValue !== 'string' && typeof rawValue !== 'number') || String(rawValue).trim() === '') return [];
    const value = String(rawValue).trim();
    if (text) {
      return /^[A-Za-z0-9 -]{1,16}$/.test(value) ? [{ label, value }] : [];
    }
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || Math.abs(numericValue) > 100_000) return [];
    return [{ label, value: percent ? `${value}%` : value }];
  });
};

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

const TeamContext = ({ team, label, recent, available, failed, loading, seasonStats }) => (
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
    {seasonStats.length > 0 && (
      <div className="pregame-season-stats">
        <h4>Season stats</h4>
        <dl>
          {seasonStats.map(stat => (
            <div className="pregame-season-stat" key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    )}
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

const PregameContext = ({ game, seasonTeams = [] }) => {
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
  const awaySeasonTeam = Array.isArray(seasonTeams) ? seasonTeams.find(team => team?.homeAway === 'away') : null;
  const homeSeasonTeam = Array.isArray(seasonTeams) ? seasonTeams.find(team => team?.homeAway === 'home') : null;

  return (
    <section className="pregame-context" aria-label="Pre-game stats" aria-busy={currentSnapshot?.loading === true}>
      <h2>Pre-game stats</h2>
      {isLoading && <p className="pregame-context-loading" role="status">Loading recent form…</p>}
      <div className="pregame-context-teams">
        <TeamContext
          team={game.awayTeam}
          label="Away team"
          recent={awayForm.recent}
          available={awayForm.available}
          failed={awayForm.failed}
          loading={isLoading}
          seasonStats={getSeasonStats(awaySeasonTeam, game.league)}
        />
        <TeamContext
          team={game.homeTeam}
          label="Home team"
          recent={homeForm.recent}
          available={homeForm.available}
          failed={homeForm.failed}
          loading={isLoading}
          seasonStats={getSeasonStats(homeSeasonTeam, game.league)}
        />
      </div>
    </section>
  );
};

export default PregameContext;
