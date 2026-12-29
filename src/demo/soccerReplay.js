/**
 * Turns one recorded, finished soccer match into the payloads ESPN would have sent at any moment
 * of it. Pure functions: (fixture, virtual time) -> scoreboard / summary JSON.
 *
 * Replayed: key events (goals, cards, substitutions), the commentary feed, the match status
 * (first half, halftime, second half, full time), the minute, and the score. NOT replayed: the
 * boxscore (possession, shots) and the rosters' player stats, which stay at the final totals.
 */
import {
  applyHeaderStatus, clone, lastIndexAtOrBefore, scheduledStatus, stripFinalOnlyFields, stripRecap, trimLabel,
} from './replayCommon';
import { getDemoHalftimeSecondsRemaining } from '../services/halftimeEstimate';

export const SOCCER_PREGAME_MS = 2 * 60 * 1000;

const isGoal = event => event?.scoringPlay === true;
const typeOf = event => String(event?.type?.text ?? '');
const eventClockValue = event => {
  const value = Number(event?.clock?.value ?? event?.time?.value);
  return Number.isFinite(value) ? value : 0;
};

/**
 * Milliseconds since `origin` for each stamp, never running backwards. A missing or unreadable
 * stamp takes the time of the entry before it.
 */
const timesSince = (stamps, origin) => {
  let previous = 0;
  return stamps.map(stamp => {
    previous = Math.max(previous, Number.isFinite(stamp) ? stamp - origin : previous);
    return previous;
  });
};

export const buildSoccerTimeline = fixture => {
  const keyEvents = fixture?.summary?.keyEvents;
  const commentary = fixture?.summary?.commentary;
  if (!Array.isArray(keyEvents) || keyEvents.length === 0) throw new TypeError('Fixture has no key events.');
  if (!Array.isArray(commentary)) throw new TypeError('Fixture has no commentary.');

  // Commentary is read in its own order (by sequence). Both feeds share one origin: the earliest
  // valid stamp of either.
  const orderedCommentary = [...commentary].sort((a, b) => (Number(a?.sequence) || 0) - (Number(b?.sequence) || 0));
  const keyStamps = keyEvents.map(event => Date.parse(event?.wallclock));
  const commentaryStamps = orderedCommentary.map(entry => Date.parse(entry?.play?.wallclock));
  const valid = [...keyStamps, ...commentaryStamps].filter(Number.isFinite);
  if (valid.length === 0) throw new TypeError('Fixture has no usable timestamps.');
  const origin = Math.min(...valid);

  const keyTimes = timesSince(keyStamps, origin);
  const commentaryTimes = timesSince(commentaryStamps, origin);
  const keySteps = keyEvents.map((event, index) => ({ event, t: keyTimes[index] }));
  const commentarySteps = orderedCommentary.map((entry, index) => ({ entry, t: commentaryTimes[index] }));
  const endMs = Math.max(keySteps.at(-1).t, commentarySteps.at(-1)?.t ?? 0);
  return { keySteps, commentarySteps, endMs };
};

export const soccerPlayedIndexAt = (timeline, ms) => lastIndexAtOrBefore(timeline.keySteps, ms);

const playedKeyEvents = (timeline, ms) => timeline.keySteps.filter(step => step.t <= ms).map(step => step.event);

/** First half / halftime / second half / full time, from which marker events have happened. */
const phaseAt = (timeline, ms) => {
  const played = playedKeyEvents(timeline, ms);
  if (played.length === 0 && ms < 0) return 'pre';
  const finished = ms >= timeline.endMs;
  if (finished) return 'final';
  const types = played.map(typeOf);
  if (types.some(type => type.startsWith('Start 2nd Half'))) return 'second';
  if (types.includes('Halftime')) return 'halftime';
  if (types.includes('Kickoff')) return 'first';
  return 'pre';
};

const statusAt = (timeline, ms, fixtureStatus) => {
  const phase = phaseAt(timeline, ms);
  if (phase === 'pre') return scheduledStatus('Kickoff soon');
  if (phase === 'final') return clone(fixtureStatus);
  if (phase === 'halftime') {
    return {
      clock: 2700, displayClock: "45'", period: 1,
      type: {
        id: '23', name: 'STATUS_HALFTIME', state: 'in', completed: false,
        description: 'Halftime', detail: 'HT', shortDetail: 'HT',
      },
    };
  }
  const period = phase === 'second' ? 2 : 1;
  // The latest minute reached in this half, from either feed (the clock restarts at 45' in the second).
  const reached = [
    ...timeline.keySteps.filter(step => step.t <= ms).map(step => step.event),
    ...timeline.commentarySteps.filter(step => step.t <= ms).map(step => ({ ...step.entry.play, clock: step.entry.time })),
  ].filter(event => (Number(event?.period?.number) || period) === period && event?.clock?.displayValue);
  const latest = reached.reduce((best, event) => (eventClockValue(event) >= eventClockValue(best) ? event : best), reached[0]);
  const displayClock = latest?.clock?.displayValue || (period === 2 ? "45'" : "0'");
  return {
    clock: eventClockValue(latest),
    displayClock,
    period,
    type: {
      id: period === 2 ? '26' : '25',
      name: period === 2 ? 'STATUS_SECOND_HALF' : 'STATUS_FIRST_HALF',
      state: 'in', completed: false,
      description: period === 2 ? 'Second Half' : 'First Half',
      detail: displayClock, shortDetail: displayClock,
    },
  };
};

/** Goals counted per team id from the goals that have happened. */
const scoresAt = (timeline, ms) => {
  const goals = new Map();
  for (const event of playedKeyEvents(timeline, ms).filter(isGoal)) {
    const id = String(event.team?.id ?? '');
    goals.set(id, (goals.get(id) ?? 0) + 1);
  }
  return goals;
};

const applyScores = (competitors, goals, isFinal) => {
  const scores = (competitors ?? []).map(competitor => goals.get(String(competitor.id ?? competitor.team?.id)) ?? 0);
  (competitors ?? []).forEach((competitor, index) => {
    competitor.score = String(scores[index]);
    competitor.winner = isFinal && scores[index] > Math.max(0, ...scores.filter((_, other) => other !== index));
  });
};

/** Scoreboard/header `details` (goals and cards) that have happened by the minute reached. */
const detailsAt = (details, timeline, ms, status) => {
  if (!Array.isArray(details)) return details;
  if (status.type.state === 'post') return details;
  if (status.type.state === 'pre') return [];
  const reached = status.type.name === 'STATUS_HALFTIME' ? 2700 + 600 : Number(status.clock) || 0;
  return details.filter(detail => eventClockValue(detail) <= reached);
};

export const buildSoccerScoreboard = (fixture, timeline, ms, { kickoffDate, speed }) => {
  const board = clone(fixture.scoreboard);
  const event = board.events[0];
  const competition = event.competitions[0];
  const status = statusAt(timeline, ms, fixture.scoreboard.events[0].status);
  const halftimeIndex = lastIndexAtOrBefore(timeline.keySteps, ms);
  const halftimeSecondsRemaining = getDemoHalftimeSecondsRemaining(
    timeline.keySteps,
    halftimeIndex,
    ms,
    speed,
    {
      league: fixture.league,
      seasonType: event.season,
      status,
    },
  );
  if (halftimeSecondsRemaining != null) status.halftimeSecondsRemaining = halftimeSecondsRemaining;
  const isFinal = status.type.state === 'post';

  event.date = kickoffDate;
  competition.date = kickoffDate;
  competition.startDate = kickoffDate;
  event.status = status;
  competition.status = clone(status);
  applyScores(competition.competitors, scoresAt(timeline, ms), isFinal);
  stripFinalOnlyFields(competition.competitors);
  stripRecap(competition, isFinal);
  competition.details = detailsAt(competition.details, timeline, ms, status);
  return board;
};

export const buildSoccerSummary = (fixture, timeline, ms, { kickoffDate }) => {
  const summary = clone(fixture.summary);
  const status = statusAt(timeline, ms, fixture.scoreboard.events[0].status);

  summary.keyEvents = timeline.keySteps.filter(step => step.t <= ms).map(step => clone(step.event));
  summary.commentary = timeline.commentarySteps.filter(step => step.t <= ms).map(step => clone(step.entry));

  const competition = summary.header?.competitions?.[0];
  if (competition) {
    competition.date = kickoffDate;
    applyHeaderStatus(competition, status);
    applyScores(competition.competitors, scoresAt(timeline, ms), status.type.state === 'post');
    stripFinalOnlyFields(competition.competitors);
    competition.details = detailsAt(competition.details, timeline, ms, status);
  }
  return summary;
};

/** Places worth jumping to: match phases, every goal, every card and every substitution. */
export const soccerMarkers = timeline => {
  const phases = [{ label: 'Pregame', ms: -SOCCER_PREGAME_MS }];
  const goals = [];
  const cards = [];
  const substitutions = [];
  for (const { event, t } of timeline.keySteps) {
    const type = typeOf(event);
    const label = trimLabel(`${event.clock?.displayValue ?? ''} ${type}${event.team?.displayName ? ` · ${event.team.displayName}` : ''}`.trim());
    if (type === 'Kickoff') phases.push({ label: 'Kickoff', ms: t });
    if (type === 'Halftime') phases.push({ label: 'Halftime', ms: t });
    if (type.startsWith('Start 2nd Half')) phases.push({ label: 'Second half', ms: t });
    if (isGoal(event)) goals.push({ ms: t, label: trimLabel(`${event.clock?.displayValue ?? ''} ${event.shortText ?? event.text ?? type}`.trim()) });
    if (/card/i.test(type)) cards.push({ ms: t, label });
    if (/substitution/i.test(type)) substitutions.push({ ms: t, label });
  }
  phases.push({ label: 'Full time', ms: timeline.endMs });
  return { phases, goals, cards, substitutions };
};
