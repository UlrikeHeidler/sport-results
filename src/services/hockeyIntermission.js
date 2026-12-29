import { getPeriodLabel } from './periodLabels';
import { LEAGUE_PERIOD_FORMATS } from '../config/constants';

const ESTIMATED_INTERMISSION_MS = LEAGUE_PERIOD_FORMATS.nhl.intermissionSeconds * 1000;
const MAX_REASONABLE_PERIOD_END_AGE_MS = 2 * 60 * 60 * 1000;

const isNhl = league => String(league ?? '').toLowerCase() === 'nhl';

/**
 * Estimate remaining intermission time from the end-of-period play's ESPN wallclock timestamp.
 * Returns null when ESPN has not supplied a usable, recent timestamp.
 */
export const getNhlIntermissionSecondsRemaining = (game, plays, now = Date.now()) => {
  const status = game?.status;
  const period = Number(status?.period);
  if (
    !isNhl(game?.league) ||
    status?.type !== 'STATUS_END_PERIOD' ||
    status.completed ||
    !Number.isInteger(period) ||
    period < 1 ||
    period > 3 ||
    !Array.isArray(plays)
  ) return null;

  const periodEnd = [...plays].reverse().find(play =>
    Number(play?.period?.number) === period &&
    String(play?.type?.text ?? '').toLowerCase() === 'period end'
  );
  const endedAt = Date.parse(periodEnd?.wallclock ?? '');
  if (!Number.isFinite(endedAt)) return null;

  const elapsedSincePeriodEnd = now - endedAt;
  if (elapsedSincePeriodEnd < -60_000 || elapsedSincePeriodEnd > MAX_REASONABLE_PERIOD_END_AGE_MS) {
    return null;
  }

  return Math.max(0, Math.ceil((ESTIMATED_INTERMISSION_MS - elapsedSincePeriodEnd) / 1000));
};

/** Adds the typical intermission estimate from a recorded period end to the next period start. */
export const getDemoIntermissionSecondsRemaining = (timeline, index, ms, speed) => {
  const currentStep = timeline?.steps?.[index];
  const period = Number(currentStep?.play?.period?.number);
  if (
    currentStep?.play?.type?.text !== 'Period End' ||
    !Number.isInteger(period) ||
    period < 1 ||
    period > 3
  ) return null;

  const nextStart = timeline.steps.find(step =>
    step.t > currentStep.t &&
    step.play?.type?.text === 'Period Start' &&
    Number(step.play?.period?.number) === period + 1
  );
  const playbackSpeed = Number(speed);
  if (!nextStart || !Number.isFinite(playbackSpeed) || playbackSpeed <= 0) return null;

  return Math.max(0, Math.ceil((nextStart.t - ms) / (playbackSpeed * 1000)));
};

export const formatIntermissionEstimate = (seconds, status, seasonType) => {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const period = Number(status?.period);
  if (!Number.isInteger(period) || period < 1 || period > 3) return null;
  const nextPeriod = getPeriodLabel('nhl', period + 1, { seasonType });
  if (!nextPeriod) return null;
  if (seconds < 60) return `${nextPeriod} starting soon`;
  const minutes = Math.ceil(seconds / 60);
  return `${nextPeriod} starting in ~${minutes} min`;
};
