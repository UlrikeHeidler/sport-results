/** Pieces every sport's replay shares: timing, clocks, running scores and hiding of final-only data. */

export const MAX_LABEL = 90;

export const clone = value => structuredClone(value);
export const trimLabel = text => String(text ?? '').slice(0, MAX_LABEL);

/**
 * A game clock ("12:34", "0:45.3", "45.3" or "0.4") as seconds, or 0 when it cannot be read.
 */
export const clockSeconds = displayValue => {
  const text = String(displayValue ?? '').trim();
  const minutes = /^(\d{1,3}):(\d{2})(?:\.\d+)?$/.exec(text);
  if (minutes) return Number(minutes[1]) * 60 + Number(minutes[2]);
  return /^\d{1,4}(?:\.\d+)?$/.test(text) ? Number(text) : 0;
};

/**
 * Turns wall-clock stamps (ms, NaN when missing) into milliseconds since the first valid one. A
 * missing stamp takes the time of the entry before it and out-of-order stamps are held back, so
 * time never runs backwards. The first entry is time 0.
 */
export const relativeTimes = stamps => {
  const origin = stamps.find(Number.isFinite) ?? 0;
  let previous = 0;
  return stamps.map((stamp, index) => {
    const raw = Number.isFinite(stamp) ? stamp - origin : previous;
    previous = index === 0 ? 0 : Math.max(previous, raw);
    return previous;
  });
};

/** `{ play, t }` steps from a list of plays that each carry a `wallclock` stamp. */
export const stepsFromPlays = plays => {
  const times = relativeTimes(plays.map(play => Date.parse(play?.wallclock)));
  return plays.map((play, index) => ({ play, t: times[index] }));
};

/** Index of the last step whose `t` is at or before `ms`, or -1 when none has happened yet. */
export const lastIndexAtOrBefore = (steps, ms) => {
  let low = 0;
  let high = steps.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (steps[mid].t <= ms) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
};

export const scheduledStatus = detail => ({
  clock: 0,
  displayClock: '0:00',
  period: 0,
  type: {
    id: '1', name: 'STATUS_SCHEDULED', state: 'pre', completed: false,
    description: 'Scheduled', detail, shortDetail: detail,
  },
});

/* ── Running scores, for sports whose plays carry the score (awayScore / homeScore) ─────────── */

/** The score after the step at `index` (0–0 before the first play). */
export const runningScore = (steps, index) => {
  if (index < 0) return { away: 0, home: 0 };
  const { play } = steps[index];
  return { away: Number(play.awayScore) || 0, home: Number(play.homeScore) || 0 };
};

/** Points (or goals, or runs) per period for each side, from the running score on every play. */
export const runningLinescores = (steps, index) => {
  const sides = { away: new Map(), home: new Map() };
  let totals = { away: 0, home: 0 };
  for (let i = 0; i <= index; i += 1) {
    const { play } = steps[i];
    const period = Number(play.period?.number) || 1;
    const score = { away: Number(play.awayScore) || 0, home: Number(play.homeScore) || 0 };
    for (const side of ['away', 'home']) {
      sides[side].set(period, (sides[side].get(period) ?? 0) + score[side] - totals[side]);
    }
    totals = score;
  }
  const lines = map => [...map.keys()].sort((a, b) => a - b)
    .map(period => ({ value: map.get(period), displayValue: String(map.get(period)), period }));
  return { away: lines(sides.away), home: lines(sides.home) };
};

/** Writes score, winner (only once final) and per-period line score onto the competitors. */
export const applyRunningScores = (competitors, steps, index, isFinal) => {
  const score = runningScore(steps, index);
  const lines = runningLinescores(steps, index);
  for (const competitor of competitors ?? []) {
    const side = competitor.homeAway === 'home' ? 'home' : 'away';
    const other = side === 'home' ? 'away' : 'home';
    competitor.score = String(score[side]);
    competitor.winner = isFinal && score[side] > score[other];
    if (index >= 0) competitor.linescores = lines[side];
    else delete competitor.linescores;
  }
};

/**
 * Sets the status on a summary's header competition. Once the game is final the recorded status is
 * kept as it is: it carries extras the scoreboard's does not (such as the winning pitcher).
 */
export const applyHeaderStatus = (competition, status) => {
  if (status.type.state !== 'post') competition.status = status;
};

/* ── Hiding what only exists once the game is over ───────────────────────────────────────────── */

/** Deletes fields that carry the final result (season leaders, running totals) from competitors. */
export const stripFinalOnlyFields = competitors => {
  for (const competitor of competitors ?? []) {
    delete competitor.leaders;
    delete competitor.statistics;
  }
};

/**
 * ESPN adds a recap to a finished game (headline, highlight videos, the game's top performers).
 * Showing it while the replay is still in progress would give the result away.
 */
export const stripRecap = (competition, isFinal) => {
  if (isFinal || !competition) return;
  for (const key of ['headlines', 'highlights', 'leaders']) delete competition[key];
};
