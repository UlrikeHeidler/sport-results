/**
 * Turns one recorded, finished football game into the payloads ESPN would have sent at any moment
 * of it. Pure functions: (fixture, virtual time) -> scoreboard / summary JSON.
 *
 * What is replayed faithfully: plays, drives (the unfinished one moves to `drives.current`, the
 * way ESPN reports a live game), scoring plays, win probability, score, clock, period, status
 * and the live `situation`. What is NOT replayed: the boxscore (team and player stats), which stays
 * at the final totals because it cannot be rebuilt from plays alone.
 */

import {
  applyHeaderStatus, applyRunningScores, clockSeconds, clone, lastIndexAtOrBefore, relativeTimes, scheduledStatus,
  stripFinalOnlyFields, stripRecap, trimLabel,
} from './replayCommon';
import { getPeriodLabel } from '../services/periodLabels';
import { getDemoHalftimeSecondsRemaining } from '../services/halftimeEstimate';

export const PREGAME_MS = 2 * 60 * 1000;
// Plays that are not snaps; they do not count toward a drive's offensive plays.
const NON_SCRIMMAGE = new Set([
  'Kickoff', 'Timeout', 'Official Timeout', 'End Period', 'Two-minute warning', 'End of Half', 'End of Game',
]);

/**
 * Flattens the recorded drives into one chronological list. Each step's `t` is milliseconds since
 * the first play, from ESPN's own wall-clock stamps (so halftime really lasts ~14 minutes). Missing
 * or out-of-order stamps are repaired so time never runs backwards.
 */
export const buildTimeline = fixture => {
  const drives = fixture?.summary?.drives?.previous;
  if (!Array.isArray(drives) || drives.length === 0) throw new TypeError('Fixture has no drives.');

  const flat = [];
  drives.forEach((drive, driveIndex) => {
    (Array.isArray(drive?.plays) ? drive.plays : []).forEach(play => flat.push({ play, driveIndex }));
  });
  if (flat.length === 0) throw new TypeError('Fixture has no plays.');

  const times = relativeTimes(flat.map(({ play }) => Date.parse(play?.wallclock)));
  const steps = flat.map((step, index) => ({ ...step, t: times[index] }));
  return { steps, endMs: steps.at(-1).t, driveCount: drives.length };
};

/** Index of the last play that has happened by `ms`, or -1 before kickoff. */
export const playedIndexAt = (timeline, ms) => lastIndexAtOrBefore(timeline.steps, ms);

/** Virtual times worth jumping to: the first play of each drive, and each scoring play. */
export const jumpTargets = timeline => {
  const driveStarts = [];
  const scores = [];
  let lastDrive = -1;
  timeline.steps.forEach(step => {
    if (step.driveIndex !== lastDrive) {
      driveStarts.push(step.t);
      lastDrive = step.driveIndex;
    }
    if (step.play?.scoringPlay) scores.push(step.t);
  });
  return { driveStarts, scores };
};

const periodLabel = (league, period, short = true) => getPeriodLabel(league, period, { short });

/**
 * Places worth jumping to, for the demo settings popup: quarters (with halftime), every drive and
 * every scoring play. Labels come from the recording, so they are cut to a sane length.
 */
export const playbackMarkers = (fixture, timeline) => {
  const league = String(fixture?.league ?? 'nfl').toLowerCase();
  const quarters = [{ label: 'Pregame', ms: -PREGAME_MS }];
  const seenPeriods = new Set();
  for (const { play, t } of timeline.steps) {
    const period = Number(play.period?.number);
    if (Number.isInteger(period) && period > 0 && !seenPeriods.has(period)) {
      seenPeriods.add(period);
      quarters.push({ label: `${periodLabel(league, period)} start`, ms: t });
    }
    if (play.type?.text === 'End of Half') quarters.push({ label: 'Halftime', ms: t });
  }
  quarters.push({ label: 'Final', ms: timeline.endMs });

  const recordedDrives = fixture?.summary?.drives?.previous ?? [];
  const drives = [];
  const scores = [];
  let lastDrive = -1;
  for (const { play, driveIndex, t } of timeline.steps) {
    if (driveIndex !== lastDrive) {
      lastDrive = driveIndex;
      const drive = recordedDrives[driveIndex] ?? {};
      drives.push({
        ms: t,
        label: trimLabel(`${driveIndex + 1}. ${drive.team?.abbreviation ?? '?'} · ${periodLabel(league, Number(play.period?.number) || 1)} `
          + `${play.clock?.displayValue ?? ''} · ${drive.displayResult ?? 'Drive'}`),
      });
    }
    if (play.scoringPlay) {
      scores.push({
        ms: t,
        label: trimLabel(`${periodLabel(league, Number(play.period?.number) || 1)} ${play.clock?.displayValue ?? ''} · ${play.text ?? 'Score'}`),
      });
    }
  }
  return { quarters, drives, scores };
};

const statusAt = (timeline, index, fixtureStatus, league = 'nfl') => {
  if (index < 0) return scheduledStatus('Kickoff soon');
  const { play } = timeline.steps[index];
  if (index === timeline.steps.length - 1) return clone(fixtureStatus);

  const period = Number(play.period?.number) || 1;
  const displayClock = play.clock?.displayValue ?? '0:00';
  if (play.type?.text === 'End of Half') {
    return {
      clock: 0, displayClock: '0:00', period,
      type: {
        id: '23', name: 'STATUS_HALFTIME', state: 'in', completed: false,
        description: 'Halftime', detail: 'Halftime', shortDetail: 'Halftime',
      },
    };
  }
  return {
    clock: clockSeconds(displayClock),
    displayClock,
    period,
    type: {
      id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false,
      description: 'In Progress',
      detail: `${displayClock} - ${periodLabel(league, period, false)}`,
      shortDetail: `${displayClock} - ${periodLabel(league, period)}`,
    },
  };
};

/** The live `situation` block ESPN adds to an in-progress game. Null when no snap is pending. */
const situationAt = (timeline, index) => {
  if (index < 0 || index >= timeline.steps.length - 1) return null;
  const last = timeline.steps[index].play;
  const next = timeline.steps[index + 1].play;
  const snap = next.start ?? last.end;
  if (!snap) return null;

  // Between a score and the next kickoff ESPN's recorded "snap" carries artifacts (down -1 with the
  // text " & Goal at LAR 35", or down 0). A live feed has no down at those moments, so leave it out.
  const hasDown = Number.isInteger(snap.down) && snap.down >= 1 && snap.down <= 4;
  const situation = {
    ...(hasDown ? { down: snap.down, distance: snap.distance } : {}),
    yardLine: snap.yardLine,
    isRedZone: typeof snap.yardsToEndzone === 'number' && snap.yardsToEndzone > 0 && snap.yardsToEndzone <= 20,
    lastPlay: {
      id: last.id,
      type: last.type,
      text: last.text,
      scoreValue: last.scoringPlay ? last.scoreValue : undefined,
      team: last.start?.team ? { id: last.start.team.id } : undefined,
      start: last.start,
      end: last.end,
      statYardage: last.statYardage,
    },
  };
  if (hasDown) {
    // Some recorded snaps (e.g. at "End Period") have a down but no display text; build it the way
    // ESPN words it ("4th & 4") so the tile never shows a blank line.
    const fallback = `${['1st', '2nd', '3rd', '4th'][snap.down - 1]} & ${snap.distance}`;
    situation.shortDownDistanceText = typeof snap.shortDownDistanceText === 'string' ? snap.shortDownDistanceText : fallback;
    situation.downDistanceText = typeof snap.downDistanceText === 'string' ? snap.downDistanceText : fallback;
  }
  if (typeof snap.possessionText === 'string') situation.possessionText = snap.possessionText;
  if (snap.team?.id != null) situation.possession = String(snap.team.id);
  return situation;
};

/** The scoreboard ESPN would return at virtual time `ms`, with the game on today's date. */
export const buildScoreboard = (fixture, timeline, ms, { kickoffDate, speed }) => {
  const board = clone(fixture.scoreboard);
  const event = board.events[0];
  const competition = event.competitions[0];
  const index = playedIndexAt(timeline, ms);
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

  const situation = status.type.state === 'in' ? situationAt(timeline, index) : null;
  if (situation) competition.situation = situation;
  else delete competition.situation;
  return board;
};

const driveIsScrimmage = play => !NON_SCRIMMAGE.has(play?.type?.text);

/** The summary ESPN would return at virtual time `ms`: finished drives, the live one, and so on. */
export const buildSummary = (fixture, timeline, ms, { kickoffDate }) => {
  const summary = clone(fixture.summary);
  const index = playedIndexAt(timeline, ms);
  const status = statusAt(timeline, index, fixture.scoreboard.events[0].status, fixture.league);
  const played = timeline.steps.slice(0, index + 1);
  const playedIds = new Set(played.map(step => String(step.play.id)));

  const previous = [];
  let current;
  summary.drives.previous.forEach((drive, driveIndex) => {
    const plays = played.filter(step => step.driveIndex === driveIndex).map(step => step.play);
    if (plays.length === 0) return;
    if (plays.length === drive.plays.length) {
      previous.push(drive);
      return;
    }
    const scrimmage = plays.filter(driveIsScrimmage);
    const yards = scrimmage.reduce((sum, play) => sum + (Number(play.statYardage) || 0), 0);
    current = {
      ...drive,
      plays,
      offensivePlays: scrimmage.length,
      yards,
      description: `${scrimmage.length} plays, ${yards} yards`,
    };
    for (const key of ['end', 'result', 'displayResult', 'shortDisplayResult', 'isScore', 'timeElapsed']) {
      delete current[key];
    }
  });
  summary.drives = current ? { current, previous } : { previous };

  summary.scoringPlays = (summary.scoringPlays ?? []).filter(play => playedIds.has(String(play.id)));
  summary.winprobability = (summary.winprobability ?? []).filter(item => playedIds.has(String(item.playId)));

  const competition = summary.header?.competitions?.[0];
  if (competition) {
    competition.date = kickoffDate;
    applyHeaderStatus(competition, status);
    applyRunningScores(competition.competitors, timeline.steps, index, status.type.state === 'post');
    stripFinalOnlyFields(competition.competitors);
    const situation = status.type.state === 'in' ? situationAt(timeline, index) : null;
    if (situation) competition.situation = situation;
    else delete competition.situation;
  }
  return summary;
};
