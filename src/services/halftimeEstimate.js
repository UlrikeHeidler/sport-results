import { getPeriodLabel } from './periodLabels';
import { HALFTIME_RULES } from '../config/constants';

const MAX_HALFTIME_AGE_MS = 2 * 60 * 60 * 1000;

const leagueOf = game => String(game?.league ?? '').toLowerCase();
const statusTypeOf = status => status?.type?.name ?? status?.type;
const playOf = step => step?.play ?? step?.event ?? step?.entry?.play;
const periodOf = play => Number(play?.period?.number);
const typeOf = play => String(play?.type?.text ?? '').toLowerCase();
const getHalftimeRule = league => Object.hasOwn(HALFTIME_RULES, league)
  ? HALFTIME_RULES[league]
  : null;

export const getHalftimeDurationSeconds = game => {
  const league = leagueOf(game);
  const rule = getHalftimeRule(league);
  if (!rule) return null;
  return rule.superBowlDurationSeconds &&
    /super bowl/i.test(String(game?.seasonType?.headline ?? ''))
    ? rule.superBowlDurationSeconds
    : rule.durationSeconds;
};

export const isHalftimeEstimateApplicable = game => {
  const league = leagueOf(game);
  const rule = getHalftimeRule(league);
  return statusTypeOf(game?.status) === 'STATUS_HALFTIME' &&
    !(game.status.completed ?? game.status.type?.completed) &&
    rule?.period === Number(game.status.period);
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
  const rule = getHalftimeRule(league);
  return Boolean(rule) &&
    typeOf(play) === rule.endPlayType.toLowerCase() &&
    periodOf(play) === rule.period;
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
