const REGULATION_PERIOD_SECONDS = 20 * 60;
const REGULAR_OVERTIME_SECONDS = 5 * 60;

const parseClock = value => {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(String(value ?? '').trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const getPenaltyDuration = play => {
  const penaltyType = String(play?.type?.penaltyType ?? '').toLowerCase();
  if (/misconduct|penalty shot/.test(penaltyType)) return null;
  const minutes = Number(play?.type?.penaltyMinutes);
  return Number.isFinite(minutes) && minutes > 0 ? minutes * 60 : null;
};

const periodStart = (period, isPostseason) => {
  if (period <= 3) return (period - 1) * REGULATION_PERIOD_SECONDS;
  return 3 * REGULATION_PERIOD_SECONDS + (period - 4) *
    (isPostseason ? REGULATION_PERIOD_SECONDS : REGULAR_OVERTIME_SECONDS);
};

const eventTime = (play, isPostseason) => {
  const period = Number(play?.period?.number);
  const elapsed = parseClock(play?.clock?.displayValue);
  if (!Number.isInteger(period) || period < 1 || elapsed == null) return null;
  const duration = period <= 3 || isPostseason
    ? REGULATION_PERIOD_SECONDS
    : REGULAR_OVERTIME_SECONDS;
  return periodStart(period, isPostseason) + Math.min(duration, elapsed);
};

const isGoal = play =>
  play?.scoringPlay === true ||
  String(play?.type?.text ?? '').toLowerCase() === 'goal' ||
  Number(play?.scoreValue) > 0;

const penaltyCanEndOnGoal = penalty =>
  !/major|match|misconduct/.test(penalty.penaltyType);

const isMajorPenalty = penalty => /major/.test(penalty.penaltyType);

/**
 * Estimates active hockey manpower from ESPN's penalty and goal play-by-play. The estimate uses
 * penalty assessments and game clock, so it is intentionally omitted when the clock is unreadable.
 */
export const getHockeyManpower = (plays, game) => {
  const status = game?.status ?? {};
  const period = Number(status.period);
  const remainingClock = parseClock(status.displayClock);
  const homeId = game?.homeTeam?.id ?? game?.teams?.home?.id;
  const awayId = game?.awayTeam?.id ?? game?.teams?.away?.id;
  if (
    !Array.isArray(plays) ||
    !Number.isInteger(period) ||
    period < 1 ||
    remainingClock == null ||
    homeId == null ||
    awayId == null ||
    !['STATUS_IN_PROGRESS', 'STATUS_OVERTIME', 'STATUS_END_PERIOD', 'STATUS_INTERMISSION'].includes(status.type)
  ) return null;

  const seasonType = game.seasonType ?? {};
  const isPostseason = seasonType.type === 3 ||
    /playoff|post-season/.test(String(seasonType.slug ?? '').toLowerCase());
  const periodDuration = period <= 3 || isPostseason
    ? REGULATION_PERIOD_SECONDS
    : REGULAR_OVERTIME_SECONDS;
  const now = periodStart(period, isPostseason) + periodDuration - remainingClock;
  const penalties = [];

  const events = plays
    .map((play, index) => ({ play, index, time: eventTime(play, isPostseason) }))
    .filter(event => event.time != null && event.time <= now)
    .sort((a, b) => a.time - b.time || a.index - b.index);

  for (const { play, time } of events) {
    for (let index = penalties.length - 1; index >= 0; index -= 1) {
      if (penalties[index].endTime <= time) penalties.splice(index, 1);
    }

    if (isGoal(play)) {
      const scoringTeamId = String(play.team?.id ?? '');
      const activePenalties = penalties.filter(penalty => !penalty.coincidental);
      const homePenalties = activePenalties.filter(penalty => penalty.teamId === String(homeId));
      const awayPenalties = activePenalties.filter(penalty => penalty.teamId === String(awayId));
      const serving = scoringTeamId === String(homeId)
        ? homePenalties.length < awayPenalties.length
          ? awayPenalties
          : []
        : scoringTeamId === String(awayId) && awayPenalties.length < homePenalties.length
          ? homePenalties
          : [];
      const eligible = serving
        .filter(penaltyCanEndOnGoal)
        .sort((a, b) => a.endTime - b.endTime)[0];
      if (eligible) {
        if (eligible.doubleMinor && time < eligible.firstSegmentEnd) {
          eligible.endTime = time + 2 * 60;
        } else {
          penalties.splice(penalties.indexOf(eligible), 1);
        }
      }
    }

    const duration = getPenaltyDuration(play);
    const penalizedTeamId = String(play.team?.id ?? '');
    if (
      duration != null &&
      [String(homeId), String(awayId)].includes(penalizedTeamId)
    ) {
      const penalty = {
        teamId: penalizedTeamId,
        duration,
        startTime: time,
        endTime: time + duration,
        penaltyType: String(play.type?.penaltyType ?? '').toLowerCase(),
        doubleMinor: /double/.test(String(play.type?.penaltyType ?? '').toLowerCase()),
        firstSegmentEnd: time + 2 * 60,
        coincidental: false,
      };
      // ESPN has no coincidental flag; matching same-clock major penalties are fight-major pairs.
      const matchingMajor = isMajorPenalty(penalty) && penalties.find(activePenalty =>
        !activePenalty.coincidental &&
        activePenalty.teamId !== penalizedTeamId &&
        activePenalty.startTime === time &&
        activePenalty.duration === duration &&
        isMajorPenalty(activePenalty)
      );
      if (matchingMajor) {
        penalty.coincidental = true;
        matchingMajor.coincidental = true;
      }
      penalties.push(penalty);
    }
  }

  for (let index = penalties.length - 1; index >= 0; index -= 1) {
    if (penalties[index].endTime <= now) penalties.splice(index, 1);
  }

  const activePenalties = penalties.filter(penalty => !penalty.coincidental);
  const homePenaltyCount = activePenalties.filter(penalty => penalty.teamId === String(homeId)).length;
  const awayPenaltyCount = activePenalties.filter(penalty => penalty.teamId === String(awayId)).length;
  const baseSkaters = period > 3 && !isPostseason ? 3 : 5;
  const homeSkaters = Math.max(3, baseSkaters - Math.min(homePenaltyCount, 2));
  const awaySkaters = Math.max(3, baseSkaters - Math.min(awayPenaltyCount, 2));
  const homeHasPowerPlay = awayPenaltyCount > homePenaltyCount;
  const awayHasPowerPlay = homePenaltyCount > awayPenaltyCount;
  const powerPlaySide = homeHasPowerPlay ? 'home' : awayHasPowerPlay ? 'away' : null;
  const isRegularOvertime = period === 4 && !isPostseason;
  const evenStrengthDisplay = homeSkaters === awaySkaters &&
    ((homeSkaters === 4 && homePenaltyCount > 0) || (homeSkaters === 3 && isRegularOvertime));

  if (!powerPlaySide && !evenStrengthDisplay) return null;

  const powerPlayTeam = powerPlaySide === 'home' ? game.homeTeam : game.awayTeam;
  const skaters = powerPlaySide
    ? powerPlaySide === 'home'
      ? `${homeSkaters}-on-${awaySkaters}`
      : `${awaySkaters}-on-${homeSkaters}`
    : `${homeSkaters}-on-${awaySkaters}`;
  const nextExpiry = powerPlaySide
    ? penalties
      .filter(penalty =>
        !penalty.coincidental &&
        penalty.teamId === (powerPlaySide === 'home' ? String(awayId) : String(homeId))
      )
      .sort((a, b) => a.endTime - b.endTime)[0]
    : null;
  const secondsRemaining = nextExpiry ? Math.max(0, Math.ceil(nextExpiry.endTime - now)) : null;
  const timeRemaining = secondsRemaining == null
    ? null
    : `${Math.floor(secondsRemaining / 60)}:${String(secondsRemaining % 60).padStart(2, '0')}`;

  return {
    powerPlay: Boolean(powerPlaySide),
    powerPlayTeamId: powerPlayTeam?.id ?? null,
    powerPlayTeam: powerPlayTeam?.abbreviation ?? powerPlayTeam?.shortDisplayName ?? powerPlayTeam?.name ?? null,
    timeRemaining,
    manpower: skaters,
  };
};
