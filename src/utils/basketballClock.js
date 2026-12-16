// Basketball game-clock helpers shared by the live situation and the win-probability history,
// so both put points on the same elapsed-time axis.

const OVERTIME_SECONDS = 5 * 60;
const MAX_PERIOD = 20; // guards against absurd values from a malformed payload

// Regulation layout per league: NBA 4x12, NCAA women 4x10, NCAA men 2x20 (halves).
const LAYOUTS = {
  nba: { periods: 4, seconds: 12 * 60 },
  ncaaw: { periods: 4, seconds: 10 * 60 },
  ncaam: { periods: 2, seconds: 20 * 60 },
};
const DEFAULT_LAYOUT = LAYOUTS.nba;

export const getBasketballLayout = (league) =>
  LAYOUTS[String(league ?? '').toLowerCase()] ?? DEFAULT_LAYOUT;

const CLOCK_MINUTES_SECONDS = /^(\d{1,3}):(\d{1,2})(?:\.\d{1,3})?$/;
const CLOCK_SECONDS_ONLY = /^\d{1,4}(?:\.\d{1,3})?$/;

/**
 * Parse a game clock ("11:35", "0:45.3", "45.3" or a number of seconds) into seconds.
 * Returns null for anything that is not a plausible clock value.
 */
export const parseClockSeconds = (value) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const minutesSeconds = CLOCK_MINUTES_SECONDS.exec(text);
  if (minutesSeconds) {
    return Number(minutesSeconds[1]) * 60 + Number(minutesSeconds[2]);
  }
  if (CLOCK_SECONDS_ONLY.test(text)) return Number(text);
  return null;
};

/**
 * Seconds elapsed since tip-off for a period number and the seconds left on that period's clock.
 * Overtime periods are five minutes. Invalid input falls back to the start of the period.
 */
export const getBasketballElapsedSeconds = (league, period, secondsLeft) => {
  const { periods, seconds } = getBasketballLayout(league);
  const periodNumber = Number.isInteger(Number(period))
    ? Math.min(Math.max(Number(period), 1), MAX_PERIOD)
    : 1;
  const isOvertime = periodNumber > periods;
  const periodLength = isOvertime ? OVERTIME_SECONDS : seconds;
  const left = parseClockSeconds(secondsLeft) ?? periodLength;
  const clamped = Math.min(left, periodLength);
  const before = isOvertime
    ? periods * seconds + (periodNumber - periods - 1) * OVERTIME_SECONDS
    : (periodNumber - 1) * seconds;
  return before + (periodLength - clamped);
};
