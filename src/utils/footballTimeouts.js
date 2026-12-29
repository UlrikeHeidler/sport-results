const REGULATION_TIMEOUTS = 3;

// ESPN data is untrusted: anything that should be a list but is not counts as an empty one.
const asList = value => (Array.isArray(value) ? value : []);

export function getFootballTimeoutTotal(league, period) {
  return Number(period) > 4
    ? (String(league || '').toLowerCase() === 'nfl' ? 2 : 1)
    : REGULATION_TIMEOUTS;
}

const normalizeTeamName = value =>
  String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const getTeamDetails = (summary, game, homeId, awayId) => {
  const details = {
    home: { id: homeId, aliases: [] },
    away: { id: awayId, aliases: [] },
  };
  const addAliases = (side, team) => {
    if (!team || typeof team !== 'object') return;
    const info = details[side];
    for (const alias of [
      team.location,
      team.name,
      team.displayName,
      team.shortDisplayName,
      team.abbreviation,
    ]) {
      const normalized = normalizeTeamName(alias);
      if (normalized && !info.aliases.includes(normalized)) info.aliases.push(normalized);
    }
  };

  addAliases('home', game?.homeTeam ?? game?.teams?.home);
  addAliases('away', game?.awayTeam ?? game?.teams?.away);
  for (const competitor of asList(summary?.header?.competitions?.[0]?.competitors)) {
    const side = competitor?.homeAway;
    if (side !== 'home' && side !== 'away') continue;
    details[side].id ??= competitor.id ?? competitor.team?.id;
    addAliases(side, competitor.team);
  }
  return details;
};

const getChallengerId = (play, teamDetails) => {
  const match = String(play?.text ?? '').match(/(?:^|[.!?]\s+)([^.!?]+?)\s+challenged\b/i);
  if (!match) return null;
  const challenger = normalizeTeamName(match[1]);
  const team = Object.values(teamDetails).find(({ aliases }) => aliases.includes(challenger));
  return team?.id ?? null;
};

/** Derive each team's remaining timeouts from ESPN's play-by-play events. */
export function getFootballTimeoutsRemaining(summary, game) {
  const competition = summary?.header?.competitions?.[0];
  const state = competition?.status?.type?.state;
  const period = Number(competition?.status?.period ?? game?.status?.period ?? 0);
  const plays = summary?.plays ?? summary?.gamepackageJSON?.plays ?? [
    ...asList(summary?.drives?.previous).flatMap(drive => asList(drive?.plays)),
    ...asList(summary?.drives?.current?.plays)
  ];

  if (state === 'pre' || period === 0) {
    return { home: REGULATION_TIMEOUTS, away: REGULATION_TIMEOUTS };
  }
  // Without a readable period the current half is unknown, so there is nothing reliable to count.
  if (!Number.isFinite(period) || !Array.isArray(plays)) return null;

  const isOvertime = period > 4;
  const firstPeriod = isOvertime ? 5 : period > 2 ? 3 : 1;
  const timeoutLimit = getFootballTimeoutTotal(game?.league, period);
  const homeId = game?.homeTeam?.id ?? game?.teams?.home?.id;
  const awayId = game?.awayTeam?.id ?? game?.teams?.away?.id;
  const teamDetails = getTeamDetails(summary, game, homeId, awayId);
  const used = { home: 0, away: 0 };
  const seenPlayIds = new Set();

  for (const play of plays) {
    if (!play) continue;
    if (play.id != null) {
      const playId = String(play.id);
      if (seenPlayIds.has(playId)) continue;
      seenPlayIds.add(playId);
    }

    const playPeriod = Number(play.period?.number ?? 0);
    if (isOvertime ? playPeriod !== period : playPeriod < firstPeriod || playPeriod > period) continue;

    let teamId = null;
    if (String(play.type?.text ?? '').toLowerCase() === 'timeout') {
      // The team that called it: the first participant flagged as such that names a team.
      const callerTeamId = participant => participant?.id ?? participant?.team?.id;
      const caller = asList(play.teamParticipants)
        .find(participant => participant?.timeout === true && callerTeamId(participant) != null);
      teamId = callerTeamId(caller);
    } else if (
      /\bchallenged\b/i.test(String(play.text ?? '')) &&
      /\btimeout\s*#\s*\d+\s*\./i.test(String(play.text ?? ''))
    ) {
      // ESPN appends a charged timeout to the challenge play instead of emitting a Timeout play.
      teamId = getChallengerId(play, teamDetails);
    }
    if (teamId == null) continue;

    if (String(teamId) === String(homeId)) used.home += 1;
    else if (String(teamId) === String(awayId)) used.away += 1;
  }

  return {
    home: Math.max(0, timeoutLimit - used.home),
    away: Math.max(0, timeoutLimit - used.away)
  };
}