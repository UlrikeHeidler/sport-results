import { LEAGUE_PERIOD_FORMATS, LEAGUES_BY_SPORT } from '../config/constants';

const ordinal = value => {
  const remainder100 = value % 100;
  if (remainder100 >= 11 && remainder100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1: return `${value}st`;
    case 2: return `${value}nd`;
    case 3: return `${value}rd`;
    default: return `${value}th`;
  }
};

const normalizeLeague = league => String(league ?? '').toLowerCase();
const statusText = status => typeof status === 'string'
  ? status.toLowerCase()
  : [status?.type, status?.shortDetail, status?.altDetail]
    .filter(value => typeof value === 'string')
    .join(' ')
    .toLowerCase();

/**
 * Return the sport-specific name for an ESPN period number.
 * `short` gives compact scoreboard/detail badges; otherwise use readable full terms.
 */
export function getPeriodLabel(league, period, { short = false, halfInning, status, seasonType } = {}) {
  const number = Number(period);
  if (!Number.isInteger(number) || number < 1) return '';

  const sport = normalizeLeague(league);
  const statusDescription = statusText(status);
  const isShootout = /shootout|penalt|(?:^|[^a-z])so(?:$|[^a-z])|final[_/]so|final[_/]pen/.test(statusDescription);
  const inningOrdinal = ordinal(number);
  const format = LEAGUE_PERIOD_FORMATS[sport];

  if (
    format?.unit === 'quarter' ||
    (format?.unit === 'half' && LEAGUES_BY_SPORT.Basketball.includes(sport))
  ) {
    if (number <= format.regulationPeriods) {
      if (format.unit === 'half') return short ? `${number}H` : `${ordinal(number)} Half`;
      return short ? `Q${number}` : `${ordinal(number)} Quarter`;
    }
    const overtimeNumber = number - format.regulationPeriods;
    const overtime = ordinal(overtimeNumber);
    return short ? (overtimeNumber === 1 ? 'OT' : `${overtimeNumber}OT`) : `${overtime} Overtime`;
  }

  if (format?.unit === 'period') {
    if (number <= format.regulationPeriods) return short ? `P${number}` : `${ordinal(number)} Period`;
    if (number >= 5 && isShootout) return short ? 'SO' : 'Shootout';
    const seasonSlug = String(seasonType?.slug ?? '').toLowerCase();
    const isPostseason = seasonType?.type === 3 || /playoff|post-season/.test(seasonSlug);
    if (!isPostseason && number === format.regulationPeriods + 1) return short ? 'OT' : 'Overtime';
    if (!isPostseason && number === format.regulationPeriods + 2) return short ? 'SO' : 'Shootout';
    const overtimeNumber = number - format.regulationPeriods;
    const overtime = ordinal(overtimeNumber);
    return short
      ? (overtimeNumber === 1 ? 'OT' : `${overtimeNumber}OT`)
      : `${overtime} Overtime`;
  }

  if (format?.unit === 'inning') {
    const inning = `${inningOrdinal}${short ? '' : ' Inning'}`;
    if (halfInning === 'top' || halfInning === 'bottom') {
      const half = halfInning === 'top' ? 'Top' : 'Bottom';
      return `${half} ${inning}`;
    }
    return inning;
  }

  if (LEAGUES_BY_SPORT.Soccer.includes(sport)) {
    if (number >= 5) return short ? 'PK' : 'Penalty Shootout';
    if (number <= 2) return short ? `${number}H` : `${ordinal(number)} Half`;
    if (number === 3) return short ? 'ET1' : '1st Extra Time';
    if (number === 4) return short ? 'ET2' : '2nd Extra Time';
  }

  return short ? `P${number}` : `Period ${number}`;
}
