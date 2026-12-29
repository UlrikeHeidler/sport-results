import { getPeriodLabel } from './periodLabels';

const SOCCER_LEAGUES = new Set([
  'bundesliga1', 'bundesliga2', 'dfb_pokal', 'ucl', 'fifa_world',
  'fifa_wwc', 'uefa_nations', 'wcq_uefa', 'uefa_euro', 'mls',
]);
const FOOTBALL_LEAGUES = new Set(['nfl', 'fbs', 'fcs']);
const BASKETBALL_LEAGUES = new Set(['nba', 'ncaam', 'ncaaw']);
const MAX_HALFTIME_AGE_MS = 2 * 60 * 60 * 1000;

const leagueOf = game => String(game?.league ?? '').toLowerCase();
const statusTypeOf = status => status?.type?.name ?? status?.type;
const playOf = step => step?.play ?? step?.event ?? step?.entry?.play;
const periodOf = play => Number(play?.period?.number);
const typeOf = play => String(play?.type?.text ?? '').toLowerCase();

export const getHalftimeDurationSeconds = game => {
  const league = leagueOf(game);
  if (SOCCER_LEAGUES.has(league)) return 15 * 60;
  if (FOOTBALL_LEAGUES.has(league)) {
    return league === 'nfl' && /super bowl/i.test(String(game?.seasonType?.headline ?? ''))
      ? 30 * 60
      : league === 'nfl' ? 13 * 60 : 20 * 60;
  }
  if (BASKETBALL_LEAGUES.has(league)) return 15 * 60;
  return null;
};

const halftimePeriod = league => {
  if (SOCCER_LEAGUES.has(league)) return 1;
  if (FOOTBALL_LEAGUES.has(league)) return 2;
  if (league === 'ncaam') return 1;
  if (league === 'nba' || league === 'ncaaw') return 2;
  return null;
};

export const isHalftimeEstimateApplicable = game => {
  const league = leagueOf(game);
  return statusTypeOf(game?.status) === 'STATUS_HALFTIME' &&
    !(game.status.completed ?? game.status.type?.completed) &&
    halftimePeriod(league) === Number(game.status.period);
};

const summaryPlays = summary => {
  const plays = Array.isArray(summary?.plays) ? summary.plays : [];
  const footballPlays = [
    ...(Array.isArray(summary?.drives?.previous) ? summary.drives.previous : []),
    ...(summary?.drives?.current ? [summary.drives.current] : []),
  ].flatMap(drive => Array.isArray(drive?.plays) ? drive.plays : []);
  const soccerEvents = [
    ...(Array.isArray(summary?.keyEvents) ? summary.keyEvents : []),
    ...(Array.isArray(summary?.commentary) ? summary.commentary : []),
  ];
  return [...plays, ...footballPlays, ...soccerEvents];
};

const isHalftimeEnd = (play, league) => {
  const type = typeOf(play);
  const period = periodOf(play);
  if (SOCCER_LEAGUES.has(league)) return type === 'halftime' && period === 1;
  if (FOOTBALL_LEAGUES.has(league)) return type === 'end of half' && period === 2;
  if (BASKETBALL_LEAGUES.has(league)) {
    return type === 'end period' && period === halftimePeriod(league);
  }
  return false;
};

/** Estimate the live halftime remainder from the provider's actual halftime-end play timestamp. */
export const getHalftimeSecondsRemaining = (game, summary, now = Date.now()) => {
  if (!isHalftimeEstimateApplicable(game)) return null;
  const durationSeconds = getHalftimeDurationSeconds(game);
  const league = leagueOf(game);
  const plays = summaryPlays(summary);
  const halftimeEnd = [...plays].reverse()
    .map(item => item?.play ?? item)
    .find(play => isHalftimeEnd(play, league));
  const endedAt = Date.parse(halftimeEnd?.wallclock ?? '');
  if (!Number.isFinite(endedAt)) return null;

  const elapsedMs = now - endedAt;
  if (elapsedMs < -60_000 || elapsedMs > MAX_HALFTIME_AGE_MS) return null;
  return Math.max(0, Math.ceil((durationSeconds * 1000 - elapsedMs) / 1000));
};

/** Use the recorded gap from halftime end to the next period in demo replay. */
export const getDemoHalftimeSecondsRemaining = (steps, index, ms, speed, game) => {
  if (!isHalftimeEstimateApplicable(game) || !Array.isArray(steps)) return null;
  const step = steps[index];
  const play = playOf(step);
  const league = leagueOf(game);
  if (!step || !isHalftimeEnd(play, league)) return null;

  const nextPeriod = Number(game.status.period) + 1;
  const nextPeriodStart = steps.find(candidate =>
    candidate.t > step.t && periodOf(playOf(candidate)) === nextPeriod
  );
  const playbackSpeed = Number(speed);
  if (!nextPeriodStart || !Number.isFinite(playbackSpeed) || playbackSpeed <= 0) return null;
  return Math.max(0, Math.ceil((nextPeriodStart.t - ms) / (playbackSpeed * 1000)));
};

export const formatHalftimeEstimate = (seconds, game) => {
  if (!Number.isFinite(seconds) || seconds < 0 || !isHalftimeEstimateApplicable(game)) return null;
  const nextPeriod = getPeriodLabel(leagueOf(game), Number(game.status.period) + 1, {
    seasonType: game.seasonType,
  });
  if (!nextPeriod) return null;
  if (seconds < 60) return `${nextPeriod} starting soon`;
  return `${nextPeriod} starting in ~${Math.ceil(seconds / 60)} min`;
};
