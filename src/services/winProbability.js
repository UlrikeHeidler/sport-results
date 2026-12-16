import { getBasketballElapsedSeconds, parseClockSeconds } from '../utils/basketballClock';

// A full game has a few hundred plays; anything far beyond that is a malformed or hostile payload.
export const MAX_WIN_PROB_ENTRIES = 1000;

const toFraction = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;

/**
 * Build the win-probability history of a game from an ESPN summary payload. Each entry is
 * { playId, time (elapsed seconds), home (0-100), away (0-100) }. Entries whose probability,
 * play or clock cannot be validated are skipped rather than guessed.
 */
export const buildWinProbabilityHistory = (summary, league) => {
  const probabilities = summary?.winprobability;
  const plays = summary?.plays;
  if (!Array.isArray(probabilities) || !Array.isArray(plays)) return [];

  const playsById = new Map();
  for (const play of plays) {
    if (play && play.id != null) playsById.set(String(play.id), play);
  }

  const entries = [];
  for (const item of probabilities.slice(-MAX_WIN_PROB_ENTRIES)) {
    const home = toFraction(item?.homeWinPercentage);
    if (home === null || item?.playId == null) continue;
    const play = playsById.get(String(item.playId));
    if (!play) continue;
    const secondsLeft = parseClockSeconds(play.clock?.displayValue ?? play.clock?.value);
    const period = Number(play.period?.number);
    if (secondsLeft === null || !Number.isInteger(period) || period < 1) continue;
    const away = toFraction(item.awayWinPercentage) ?? 1 - home;
    entries.push({
      playId: String(item.playId),
      time: getBasketballElapsedSeconds(league, period, secondsLeft),
      home: home * 100,
      away: away * 100,
    });
  }
  return entries;
};

/**
 * Combine the full history loaded from the summary with entries collected live. A play that is in
 * both is kept once (the summary's copy), and the result stays in game-time order.
 */
export const mergeWinProbHistory = (seeded, live) => {
  const seededIds = new Set(seeded.map(entry => entry.playId));
  const extra = live.filter(entry => !entry.playId || !seededIds.has(entry.playId));
  return [...seeded, ...extra]
    .sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
    .slice(-MAX_WIN_PROB_ENTRIES);
};
