import { isGameFinal, isGameInBreak, isGameOngoing, isGameScheduled } from '../config/constants';
import { getLiveStateLabel } from './normalizeStatus';
import { getPeriodLabel } from './periodLabels';

export const getBreakLabel = status => {
  if (!status || !status.type) return 'Break';

  const breakLabels = {
    STATUS_HALFTIME: 'Halftime',
    STATUS_HALFTIME_ET: 'Halftime (ET)',
    STATUS_END_OF_REGULATION: 'End of Regulation',
    STATUS_END_PERIOD: 'End of Period',
    STATUS_BREAK: 'Break',
    STATUS_INTERMISSION: 'Intermission'
  };

  return breakLabels[status.type] || 'Break';
};

const formatGameTimeWithBreakLabel = (date, status, league, breakLabel, seasonType) => {
  try {
    if (status?.resultsPending) return 'pending results';

    if (league && String(league).toLowerCase() === 'mlb') {
      if (isGameOngoing(status) || isGameFinal(status)) return '';
      if (date instanceof Date) {
        return date.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        });
      }
      return String(date);
    }

    if (isGameFinal(status)) return 'Final';
    if (isGameInBreak(status)) {
      return breakLabel(status, league, seasonType);
    }

    // `status` is checked here, not only inside isGameOngoing, so it is known to be set below.
    if (status && isGameOngoing(status)) {
      if (status.type === 'STATUS_PENALTIES' || status.type === 'STATUS_SHOOTOUT') {
        const label = getPeriodLabel(league, status.period, { status, seasonType });
        return label.startsWith('Period ') ? 'Penalty Shootout' : label || 'Penalty Shootout';
      }
      const clock = `${status.displayClock || ''}`.trim();
      if (!clock) return 'Live';
      const periodLabel = Number.isFinite(status.period)
        ? getPeriodLabel(league, status.period, { status, seasonType })
        : '';
      // Without a usable period, show the clock alone rather than "Period undefined".
      return periodLabel ? `${clock} - ${periodLabel}` : clock;
    }

    if (isGameScheduled(status)) {
      if (date instanceof Date) {
        return date.toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        });
      }
      return String(date);
    }

    return status && status.type
      ? String(status.type).replace('STATUS_', '').replace('_', ' ')
      : '';
  } catch (error) {
    console.error('formatGameTime error', error, date, status, league);
    return '';
  }
};

export const formatGameTime = (date, status = {}, league = '', seasonType) =>
  formatGameTimeWithBreakLabel(date, status, league, getLiveStateLabel, seasonType);

export const formatGameTimeForGameHelpers = (date, status = {}, league = '', seasonType) =>
  formatGameTimeWithBreakLabel(date, status, league, getBreakLabel, seasonType);

export const getStatusClass = status => {
  if (isGameFinal(status)) return 'final';
  if (isGameOngoing(status)) return 'live';
  return 'scheduled';
};
