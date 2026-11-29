const TIMEOUTS_BY_LEAGUE = {
  nba: { regulation: 7, perOvertime: 2, regulationPeriods: 4 },
  ncaam: { regulation: 6, perOvertime: 1, regulationPeriods: 2 },
  ncaaw: { regulation: 5, perOvertime: 1, regulationPeriods: 2 },
};

const getPeriodNumber = value => {
  const period = Number(value);
  return Number.isInteger(period) && period > 0 ? period : 0;
};

export function getBasketballTimeoutCounts(summary, game) {
  const leagueRules = TIMEOUTS_BY_LEAGUE[(game?.league || '').toLowerCase()];
  if (!leagueRules) return null;

  const competition = summary?.header?.competitions?.[0];
  const plays = summary?.plays ?? summary?.gamepackageJSON?.plays;
  const state = competition?.status?.type?.state;
  if (state === 'pre' || game?.status?.state === 'pre') {
    const total = leagueRules.regulation;
    return {
      home: { total, remaining: total },
      away: { total, remaining: total },
    };
  }
  if (!Array.isArray(plays)) return null;

  const homeId = game?.homeTeam?.id ?? game?.teams?.home?.id;
  const awayId = game?.awayTeam?.id ?? game?.teams?.away?.id;
  if (homeId == null || awayId == null) return null;

  const currentPeriod = Math.max(
    getPeriodNumber(competition?.status?.period),
    getPeriodNumber(game?.status?.period),
    ...plays.map(play => getPeriodNumber(play?.period?.number)),
  );
  const overtimePeriods = Math.max(0, currentPeriod - leagueRules.regulationPeriods);
  const total = leagueRules.regulation + overtimePeriods * leagueRules.perOvertime;
  const taken = { home: 0, away: 0 };

  for (const play of plays) {
    const type = String(play?.type?.text ?? '').toLowerCase();
    const isTeamTimeout = (type.includes('timeout') && !type.startsWith('official')) ||
      /charged with a timeout/i.test(String(play?.text ?? ''));
    if (!isTeamTimeout) continue;

    const teamId = play?.team?.id;
    if (teamId == null) continue;
    if (String(teamId) === String(homeId)) taken.home += 1;
    else if (String(teamId) === String(awayId)) taken.away += 1;
  }

  return {
    home: { total, remaining: Math.max(0, total - taken.home) },
    away: { total, remaining: Math.max(0, total - taken.away) },
  };
}
