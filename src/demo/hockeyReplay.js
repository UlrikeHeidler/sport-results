/**
 * Turns one recorded, finished hockey game into the payloads ESPN would have sent at any moment of
 * it. Pure functions: (fixture, virtual time) -> scoreboard / summary JSON.
 *
 * Replayed: the play-by-play (the app derives the power play from the latest play's strength, as it
 * does for a live game), score, period, game clock, intermissions and per-period goals. NOT replayed:
 * the boxscore (shots, player stats), which stays at the final totals.
 */
import {
  applyHeaderStatus, applyRunningScores, clockSeconds, clone, lastIndexAtOrBefore, scheduledStatus, stepsFromPlays,
  stripFinalOnlyFields, stripRecap, trimLabel,
} from './replayCommon';
import { getPeriodLabel } from '../services/periodLabels';
import { getDemoIntermissionSecondsRemaining } from '../services/hockeyIntermission';

export const HOCKEY_PREGAME_MS = 2 * 60 * 1000;
// Regular periods run 20 minutes; the overtime shown here is 5.
const periodSeconds = period => (period > 3 ? 300 : 1200);

const periodName = (period, status, seasonType) => getPeriodLabel('nhl', period, { status, seasonType });
const isPostseason = seasonType =>
  seasonType?.type === 3 || /playoff|post-season/.test(String(seasonType?.slug ?? '').toLowerCase());

/**
 * The scoreboard clock counts down, but ESPN stamps every play with the time ELAPSED in its period
 * (0:00 at the puck drop, 20:00 at the horn). Converts one to the other.
 */
export const remainingClock = play => {
  const left = Math.max(0, periodSeconds(Number(play.period?.number) || 1) - clockSeconds(play.clock?.displayValue));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

export const buildHockeyTimeline = fixture => {
  const plays = fixture?.summary?.plays;
  if (!Array.isArray(plays) || plays.length === 0) throw new TypeError('Fixture has no plays.');
  const steps = stepsFromPlays(plays);
  return { steps, endMs: steps.at(-1).t };
};

export const hockeyPlayedIndexAt = (timeline, ms) => lastIndexAtOrBefore(timeline.steps, ms);

const statusAt = (timeline, index, fixtureStatus, seasonType) => {
  if (index < 0) return scheduledStatus('Puck drop soon');
  if (index === timeline.steps.length - 1) return clone(fixtureStatus);
  const { play } = timeline.steps[index];
  const period = Number(play.period?.number) || 1;

  if (period >= 5 && !isPostseason(seasonType)) {
    return {
      clock: 0, displayClock: '', period,
      type: {
        id: '25', name: 'STATUS_SHOOTOUT', state: 'in', completed: false,
        description: 'Shootout', detail: 'Shootout', shortDetail: 'SO', altDetail: 'SO',
      },
    };
  }

  if (play.type?.text === 'Period End') {
    return {
      clock: 0, displayClock: '0:00', period,
      type: {
        id: '22', name: 'STATUS_END_PERIOD', state: 'in', completed: false,
        description: 'End of Period',
        detail: `End of ${periodName(period, undefined, seasonType)}`,
        shortDetail: `End of ${periodName(period, undefined, seasonType)}`,
      },
    };
  }
  const displayClock = remainingClock(play);
  return {
    clock: clockSeconds(displayClock),
    displayClock,
    period,
    type: {
      id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false,
      description: 'In Progress',
      detail: `${displayClock} - ${periodName(period, fixtureStatus, seasonType)}`,
      shortDetail: `${displayClock} - ${getPeriodLabel('nhl', period, { short: true, status: fixtureStatus, seasonType })}`,
    },
  };
};

const situationAt = (timeline, index) => {
  if (index < 0) return null;
  const { play } = timeline.steps[index];
  return {
    lastPlay: {
      id: play.id,
      type: play.type,
      text: play.text,
      team: play.team?.id != null ? { id: String(play.team.id) } : undefined,
    },
  };
};

export const buildHockeyScoreboard = (fixture, timeline, ms, { kickoffDate, speed }) => {
  const board = clone(fixture.scoreboard);
  const event = board.events[0];
  const competition = event.competitions[0];
  const index = hockeyPlayedIndexAt(timeline, ms);
  const seasonType = event.season?.type != null
    ? { type: event.season.type, slug: event.season.slug }
    : null;
  const status = statusAt(timeline, index, fixture.scoreboard.events[0].status, seasonType);
  const intermissionSecondsRemaining = getDemoIntermissionSecondsRemaining(timeline, index, ms, speed);
  if (intermissionSecondsRemaining != null) {
    status.intermissionSecondsRemaining = intermissionSecondsRemaining;
  }
  const isFinal = status.type.state === 'post';

  event.date = kickoffDate;
  competition.date = kickoffDate;
  event.status = status;
  competition.status = clone(status);
  applyRunningScores(competition.competitors, timeline.steps, index, isFinal);
  stripFinalOnlyFields(competition.competitors);
  stripRecap(competition, isFinal);

  const situation = status.type.state === 'in' ? situationAt(timeline, index) : null;
  if (situation) competition.situation = situation;
  else delete competition.situation;
  return board;
};

export const buildHockeySummary = (fixture, timeline, ms, { kickoffDate }) => {
  const summary = clone(fixture.summary);
  const index = hockeyPlayedIndexAt(timeline, ms);
  const status = statusAt(
    timeline,
    index,
    fixture.scoreboard.events[0].status,
    fixture.scoreboard.events[0].season,
  );

  summary.plays = timeline.steps.slice(0, index + 1).map(step => clone(step.play));
  const competition = summary.header?.competitions?.[0];
  if (competition) {
    competition.date = kickoffDate;
    applyHeaderStatus(competition, status);
    applyRunningScores(competition.competitors, timeline.steps, index, status.type.state === 'post');
    stripFinalOnlyFields(competition.competitors);
  }
  return summary;
};

const ordinalPeriod = (play, seasonType) => getPeriodLabel('nhl', Number(play.period?.number) || 1, {
  status: play.type?.text ?? play.text,
  seasonType,
});
const periodMarkerName = (play, seasonType) => ordinalPeriod(play, seasonType).replace(/ Period$/, '');

/** Places worth jumping to: periods and intermissions, every goal and every penalty. */
export const hockeyMarkers = (timeline, seasonType) => {
  const periods = [{ label: 'Pregame', ms: -HOCKEY_PREGAME_MS }];
  const goals = [];
  const penalties = [];
  for (const { play, t } of timeline.steps) {
    const type = play.type?.text;
    if (type === 'Period Start') {
      const periodLabel = ordinalPeriod(play, seasonType);
      periods.push({
        label: periodLabel === 'Shootout' ? 'Shootout start' : `${periodMarkerName(play, seasonType)} period start`,
        ms: t,
      });
    }
    if ((type === 'Period End' || type === 'Shootout End') && t < timeline.endMs) {
      periods.push({
        label: type === 'Shootout End' ? 'End of Shootout' : `End of ${periodMarkerName(play, seasonType)}`,
        ms: t,
      });
    }
    const label = `${ordinalPeriod(play, seasonType)} ${play.clock?.displayValue ?? ''} · ${play.text ?? ''}`;
    if (play.scoringPlay) goals.push({ ms: t, label: trimLabel(label) });
    if (play.type?.penaltyMinutes != null) penalties.push({ ms: t, label: trimLabel(label) });
  }
  periods.push({ label: 'Final', ms: timeline.endMs });
  return { periods, goals, penalties };
};
