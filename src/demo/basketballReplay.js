/**
 * Turns one recorded, finished basketball game into the payloads ESPN would have sent at any moment
 * of it. Pure functions: (fixture, virtual time) -> scoreboard / summary JSON.
 *
 * Replayed: the play-by-play (with shot coordinates, for the court view), the win-probability
 * series (the trend graph reads it from the summary), score, quarter, game clock, timeouts between
 * quarters and halftime, and per-quarter points. NOT replayed: the boxscore (player and team
 * stats), which stays at the final totals.
 */
import {
  applyHeaderStatus, applyRunningScores, clockSeconds, clone, lastIndexAtOrBefore, scheduledStatus, stepsFromPlays,
  stripFinalOnlyFields, stripRecap, trimLabel,
} from './replayCommon';
import { getPeriodLabel } from '../services/periodLabels';
import { getDemoHalftimeSecondsRemaining } from '../services/halftimeEstimate';
import { HALFTIME_RULES } from '../config/constants';

export const BASKETBALL_PREGAME_MS = 2 * 60 * 1000;

const periodName = (league, period) => getPeriodLabel(league, period);
const periodShort = (league, period) => getPeriodLabel(league, period, { short: true });

export const buildBasketballTimeline = fixture => {
  const plays = fixture?.summary?.plays;
  if (!Array.isArray(plays) || plays.length === 0) throw new TypeError('Fixture has no plays.');
  const steps = stepsFromPlays(plays);
  return { steps, endMs: steps.at(-1).t };
};

export const basketballPlayedIndexAt = (timeline, ms) => lastIndexAtOrBefore(timeline.steps, ms);

const statusAt = (timeline, index, fixtureStatus, league = 'nba') => {
  if (index < 0) return scheduledStatus('Tip-off soon');
  if (index === timeline.steps.length - 1) return clone(fixtureStatus);
  const { play } = timeline.steps[index];
  const period = Number(play.period?.number) || 1;

  if (play.type?.text === 'End Period') {
    const halftime = Object.hasOwn(HALFTIME_RULES, league) &&
      HALFTIME_RULES[league].period === period;
    const detail = halftime ? 'Halftime' : `End of ${periodName(league, period)}`;
    return {
      clock: 0, displayClock: '0.0', period,
      type: {
        id: halftime ? '23' : '22', name: halftime ? 'STATUS_HALFTIME' : 'STATUS_END_PERIOD', state: 'in',
        completed: false, description: detail, detail, shortDetail: detail,
      },
    };
  }
  const displayClock = play.clock?.displayValue ?? '0.0';
  return {
    clock: clockSeconds(displayClock),
    displayClock,
    period,
    type: {
      id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false,
      description: 'In Progress',
      detail: `${displayClock} - ${periodName(league, period)}`,
      shortDetail: `${displayClock} - ${periodShort(league, period)}`,
    },
  };
};

/** The live `situation`: the last play with its win probability, which the trend graph accumulates. */
const situationAt = (timeline, index, probabilityByPlay) => {
  if (index < 0) return null;
  const { play } = timeline.steps[index];
  const entry = probabilityByPlay.get(String(play.id));
  const home = Number(entry?.homeWinPercentage);
  const tie = Number(entry?.tiePercentage) || 0;
  return {
    lastPlay: {
      id: play.id,
      type: play.type,
      text: play.text,
      team: play.team?.id != null ? { id: String(play.team.id) } : undefined,
      scoringPlay: play.scoringPlay,
      scoreValue: play.scoreValue,
      probability: Number.isFinite(home)
        ? { homeWinPercentage: home, awayWinPercentage: Math.max(0, 1 - home - tie), tiePercentage: tie }
        : undefined,
    },
  };
};

const probabilityMap = fixture => new Map((fixture.summary.winprobability ?? [])
  .filter(item => item?.playId != null).map(item => [String(item.playId), item]));

export const buildBasketballScoreboard = (fixture, timeline, ms, { kickoffDate, speed }) => {
  const board = clone(fixture.scoreboard);
  const event = board.events[0];
  const competition = event.competitions[0];
  const index = basketballPlayedIndexAt(timeline, ms);
  const status = statusAt(timeline, index, fixture.scoreboard.events[0].status, fixture.league);
  const halftimeSecondsRemaining = getDemoHalftimeSecondsRemaining(
    timeline.steps,
    index,
    ms,
    speed,
    { league: fixture.league, seasonType: event.season, status },
  );
  if (halftimeSecondsRemaining != null) status.halftimeSecondsRemaining = halftimeSecondsRemaining;
  const isFinal = status.type.state === 'post';

  event.date = kickoffDate;
  competition.date = kickoffDate;
  event.status = status;
  competition.status = clone(status);
  applyRunningScores(competition.competitors, timeline.steps, index, isFinal);
  stripFinalOnlyFields(competition.competitors);
  stripRecap(competition, isFinal);

  const situation = status.type.state === 'in' ? situationAt(timeline, index, probabilityMap(fixture)) : null;
  if (situation) competition.situation = situation;
  else delete competition.situation;
  return board;
};

export const buildBasketballSummary = (fixture, timeline, ms, { kickoffDate }) => {
  const summary = clone(fixture.summary);
  const index = basketballPlayedIndexAt(timeline, ms);
  const status = statusAt(timeline, index, fixture.scoreboard.events[0].status, fixture.league);
  const played = timeline.steps.slice(0, index + 1);
  const playedIds = new Set(played.map(step => String(step.play.id)));

  summary.plays = played.map(step => clone(step.play));
  summary.winprobability = (summary.winprobability ?? []).filter(item => playedIds.has(String(item.playId)));

  const competition = summary.header?.competitions?.[0];
  if (competition) {
    competition.date = kickoffDate;
    applyHeaderStatus(competition, status);
    applyRunningScores(competition.competitors, timeline.steps, index, status.type.state === 'post');
    stripFinalOnlyFields(competition.competitors);
  }
  return summary;
};

const labelFor = (play, league) =>
  trimLabel(`${periodShort(league, Number(play.period?.number) || 1)} ${play.clock?.displayValue ?? ''} · ${play.text ?? ''}`
    + ` (${play.awayScore ?? 0}–${play.homeScore ?? 0})`);

/** Places worth jumping to: quarters, halftime, every basket and free throw, and every timeout. */
export const basketballMarkers = (timeline, league = 'nba') => {
  const periods = [{ label: 'Pregame', ms: -BASKETBALL_PREGAME_MS }];
  const scores = [];
  const timeouts = [];
  const seen = new Set();
  for (const { play, t } of timeline.steps) {
    const period = Number(play.period?.number) || 1;
    if (!seen.has(period)) {
      seen.add(period);
      periods.push({ label: `${periodShort(league, period)} start`, ms: t });
    }
    if (play.type?.text === 'End Period' && t < timeline.endMs) {
      periods.push({
        label: period === 2 && league !== 'ncaaw' ? 'Halftime' : `End of ${periodShort(league, period)}`,
        ms: t,
      });
    }
    if (play.scoringPlay) scores.push({ ms: t, label: labelFor(play, league) });
    if (/timeout/i.test(play.type?.text ?? '')) timeouts.push({ ms: t, label: labelFor(play, league) });
  }
  periods.push({ label: 'Final', ms: timeline.endMs });
  return { periods, scores, timeouts };
};
