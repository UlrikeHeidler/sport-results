/**
 * Turns one recorded, finished baseball game into the payloads ESPN would have sent at any moment
 * of it. Pure functions: (fixture, virtual time) -> scoreboard / summary JSON.
 *
 * Replayed: the pitch-by-pitch play log, score, inning and half, the ball-strike count, outs,
 * runners on base, the batter and pitcher at the plate, hits and errors, the per-inning line score
 * and the series line. NOT replayed: the boxscore (batting and pitching lines), which stays at
 * the final totals.
 */
import {
  applyHeaderStatus, applyRunningScores, clone, lastIndexAtOrBefore, scheduledStatus, stepsFromPlays, stripFinalOnlyFields,
  stripRecap, trimLabel,
} from './replayCommon';

export const BASEBALL_PREGAME_MS = 2 * 60 * 1000;

const ORDINALS = { 1: '1st', 2: '2nd', 3: '3rd' };
const ordinal = n => ORDINALS[n] ?? `${n}th`;
const HITS = new Set(['Single', 'Double', 'Triple', 'Home Run']);
// Plays that open or close an at-bat or an inning: the count is 0-0 and nobody is mid-pitch.
const AT_BAT_BOUNDARY = new Set(['Play Result', 'End Batter/Pitcher', 'Start Inning', 'End Inning']);

export const buildBaseballTimeline = fixture => {
  const plays = fixture?.summary?.plays;
  if (!Array.isArray(plays) || plays.length === 0) throw new TypeError('Fixture has no plays.');
  const steps = stepsFromPlays(plays);
  return { steps, endMs: steps.at(-1).t };
};

export const baseballPlayedIndexAt = (timeline, ms) => lastIndexAtOrBefore(timeline.steps, ms);

/** "Top 3rd", "Mid 3rd", "Bot 3rd" or "End 3rd" for the half-inning a play belongs to. */
export const halfLabel = (play, { long = false } = {}) => {
  const inning = Number(play.period?.number) || 1;
  const kind = String(play.period?.type ?? 'Top');
  const names = long
    ? { Top: 'Top', Mid: 'Middle', Bottom: 'Bottom', End: 'End' }
    : { Top: 'Top', Mid: 'Mid', Bottom: 'Bot', End: 'End' };
  return `${names[kind] ?? 'Top'} ${ordinal(inning)}`;
};

const isBreak = play => ['Mid', 'End'].includes(play?.period?.type);

const statusAt = (timeline, index, fixtureStatus) => {
  if (index < 0) return scheduledStatus('First pitch soon');
  if (index === timeline.steps.length - 1) return clone(fixtureStatus);
  const { play } = timeline.steps[index];
  return {
    clock: 0,
    displayClock: '0:00',
    period: Number(play.period?.number) || 1,
    type: {
      id: '2', name: 'STATUS_IN_PROGRESS', state: 'in', completed: false,
      description: 'In Progress',
      detail: halfLabel(play, { long: true }),
      shortDetail: halfLabel(play),
    },
  };
};

/** Names for the ids in the plays' participants, from the boxscore (the plays carry ids only). */
const athleteNames = fixture => {
  const names = new Map();
  for (const team of fixture.summary.boxscore?.players ?? []) {
    for (const group of team.statistics ?? []) {
      for (const entry of group.athletes ?? []) {
        const athlete = entry?.athlete;
        if (athlete?.id != null) names.set(String(athlete.id), athlete);
      }
    }
  }
  return names;
};

const participant = (play, role) => play?.participants?.find(item => item?.type === role)?.athlete;

/** The live `situation` of an at-bat: count, outs, runners, batter and pitcher. */
const situationAt = (fixture, timeline, index, names) => {
  if (index < 0) return null;
  const { play } = timeline.steps[index];
  const lastPlay = {
    id: play.id,
    type: play.type,
    text: play.text,
    team: play.team?.id != null ? { id: String(play.team.id) } : undefined,
  };
  if (isBreak(play)) {
    return { lastPlay, balls: 0, strikes: 0, outs: 0, onFirst: false, onSecond: false, onThird: false };
  }

  const boundary = AT_BAT_BOUNDARY.has(play.type?.text);
  const outs = Math.min(3, Math.max(0, Number(play.outs) || 0));

  // Batter and pitcher come from the latest pitch or at-bat play in this half-inning.
  let batterId;
  let pitcherId;
  let bats;
  let pitches = 0;
  for (let i = index; i >= 0; i -= 1) {
    const earlier = timeline.steps[i].play;
    if (i < index && (earlier.period?.number !== play.period?.number || earlier.period?.type !== play.period?.type)) break;
    batterId ??= participant(earlier, 'batter')?.id;
    pitcherId ??= participant(earlier, 'pitcher')?.id;
    bats ??= earlier.bats?.abbreviation;
    if (batterId && pitcherId) break;
  }
  if (pitcherId) {
    pitches = timeline.steps.slice(0, index + 1)
      .filter(step => step.play.pitchType && String(participant(step.play, 'pitcher')?.id) === String(pitcherId)).length;
  }
  const person = id => {
    if (id == null) return null;
    const known = names.get(String(id));
    return { id: String(id), displayName: known?.displayName ?? `Player ${id}`, shortName: known?.shortName };
  };

  return {
    lastPlay,
    balls: boundary ? 0 : Number(play.resultCount?.balls) || 0,
    strikes: boundary ? 0 : Number(play.resultCount?.strikes) || 0,
    outs,
    onFirst: Boolean(play.onFirst),
    onSecond: Boolean(play.onSecond),
    onThird: Boolean(play.onThird),
    batter: batterId ? { athlete: person(batterId), summary: bats ? `Bats ${bats}` : '' } : undefined,
    pitcher: pitcherId ? { athlete: person(pitcherId), summary: `${pitches} P` } : undefined,
  };
};

/** Hits for the batting side and errors charged to the fielding side, from the finished at-bats. */
const hitsAndErrorsAt = (timeline, index) => {
  const totals = { away: { hits: 0, errors: 0 }, home: { hits: 0, errors: 0 } };
  for (let i = 0; i <= index; i += 1) {
    const { play } = timeline.steps[i];
    if (play.type?.text !== 'Play Result') continue;
    const batting = play.period?.type === 'Bottom' ? 'home' : 'away';
    const fielding = batting === 'home' ? 'away' : 'home';
    const result = String(play.alternativeType?.text ?? '');
    if (HITS.has(result)) totals[batting].hits += 1;
    // An error is often only named in the text ("safe at second on fielding error by ..."), also on a hit.
    if (/\berror\b/i.test(`${result} ${play.text ?? ''}`)) totals[fielding].errors += 1;
  }
  return totals;
};

/**
 * A finished series reads "MIL wins series 4-1", which would give the result away. While the game is
 * on, show the series as it stood before it: the winner's total minus this game. `winnerId` is the
 * game's winner in the recording (the replayed competitors hide it until the game is over).
 */
const seriesAt = (competition, winnerId) => {
  const series = competition.series;
  if (!series || winnerId == null || series.completed !== true || !Array.isArray(series.competitors)) return;
  series.completed = false;
  // Recordings are data files: ignore entries that are not objects. Fewer than two real teams
  // cannot be compared, so show no series line rather than the one that names the winner.
  const competitors = series.competitors.filter(item => item !== null && typeof item === 'object');
  if (competitors.length < 2) {
    delete series.summary;
    return;
  }

  const wins = competitors.map((item) => {
    item.wins = Math.max(0, (Number(item.wins) || 0) - (String(item.id) === String(winnerId) ? 1 : 0));
    return { id: String(item.id), wins: item.wins };
  });
  const abbreviation = id => competition.competitors.find(item => String(item?.id) === id)?.team?.abbreviation ?? '';
  const [first, second] = [...wins].sort((a, b) => b.wins - a.wins);
  series.summary = first.wins === second.wins
    ? `Series tied ${first.wins}-${second.wins}`
    : `${abbreviation(first.id)} leads series ${first.wins}-${second.wins}`;
};

export const buildBaseballScoreboard = (fixture, timeline, ms, { kickoffDate }) => {
  const board = clone(fixture.scoreboard);
  const event = board.events[0];
  const competition = event.competitions[0];
  const index = baseballPlayedIndexAt(timeline, ms);
  const status = statusAt(timeline, index, fixture.scoreboard.events[0].status);
  const isFinal = status.type.state === 'post';

  event.date = kickoffDate;
  competition.date = kickoffDate;
  event.status = status;
  competition.status = clone(status);
  applyRunningScores(competition.competitors, timeline.steps, index, isFinal);
  stripFinalOnlyFields(competition.competitors);
  stripRecap(competition, isFinal);

  const totals = hitsAndErrorsAt(timeline, index);
  for (const competitor of competition.competitors) {
    const side = competitor.homeAway === 'home' ? 'home' : 'away';
    competitor.hits = totals[side].hits;
    competitor.errors = totals[side].errors;
  }
  if (!isFinal) {
    seriesAt(competition, fixture.scoreboard.events[0].competitions[0].competitors.find(item => item.winner)?.id);
  }

  const situation = status.type.state === 'in' ? situationAt(fixture, timeline, index, athleteNames(fixture)) : null;
  if (situation) competition.situation = situation;
  else delete competition.situation;
  return board;
};

/** The winning, losing and saving pitchers are noted on the boxscore once a game has been decided. */
const hidePitchingDecisions = boxscore => {
  for (const team of boxscore?.players ?? []) {
    for (const group of team.statistics ?? []) {
      for (const entry of group.athletes ?? []) {
        if (Array.isArray(entry.notes)) entry.notes = entry.notes.filter(note => note?.type !== 'pitchingDecision');
      }
    }
  }
};

export const buildBaseballSummary = (fixture, timeline, ms, { kickoffDate }) => {
  const summary = clone(fixture.summary);
  const index = baseballPlayedIndexAt(timeline, ms);
  const status = statusAt(timeline, index, fixture.scoreboard.events[0].status);
  if (status.type.state !== 'post') hidePitchingDecisions(summary.boxscore);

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

const labelFor = play =>
  trimLabel(`${halfLabel(play)} · ${play.text ?? ''} (${play.awayScore ?? 0}–${play.homeScore ?? 0})`);

/** Places worth jumping to: every half-inning, every run, every hit and every strikeout. */
export const baseballMarkers = timeline => {
  const periods = [{ label: 'Pregame', ms: -BASEBALL_PREGAME_MS }];
  const runs = [];
  const hits = [];
  const strikeouts = [];
  for (const { play, t } of timeline.steps) {
    if (play.type?.text === 'Start Inning') periods.push({ label: halfLabel(play), ms: t });
    if (play.scoringPlay && play.type?.text === 'Play Result') runs.push({ ms: t, label: labelFor(play) });
    if (play.type?.text === 'Play Result') {
      const result = String(play.alternativeType?.text ?? '');
      if (HITS.has(result)) hits.push({ ms: t, label: labelFor(play) });
      if (/^Strike (Looking|Swinging)/.test(result)) strikeouts.push({ ms: t, label: labelFor(play) });
    }
  }
  periods.push({ label: 'Final', ms: timeline.endMs });
  return { periods, runs, hits, strikeouts };
};
