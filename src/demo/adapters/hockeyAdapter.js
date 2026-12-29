import {
  HOCKEY_PREGAME_MS, buildHockeyScoreboard, buildHockeySummary, buildHockeyTimeline, hockeyMarkers,
  hockeyPlayedIndexAt, remainingClock,
} from '../hockeyReplay';
import { getPeriodLabel } from '../../services/periodLabels';

const ESPN_SPORT_PATH = '/apis/site/v2/sports/hockey';

/** Demo adapter for an ESPN hockey game recorded by scripts/record-demo-fixture.mjs. */
export const createHockeyAdapter = fixture => {
  const timeline = buildHockeyTimeline(fixture);
  const event = fixture.scoreboard.events[0];
  const league = String(fixture.league ?? 'nhl').toLowerCase();
  const isShootoutExample = fixture.sport === 'hockey-shootout';
  const seasonType = event.season ?? null;
  const markers = hockeyMarkers(timeline, seasonType);

  return {
    id: isShootoutExample ? 'nhlshootout' : league,
    league,
    label: isShootoutExample ? 'NHL Shootout' : league.toUpperCase(),
    name: String(event.shortName ?? ''),
    recordedAt: fixture.recordedAt,
    eventId: String(event.id),
    scoreboardPath: `${ESPN_SPORT_PATH}/${league}/scoreboard`,
    summaryPath: `${ESPN_SPORT_PATH}/${league}/summary`,
    pregameMs: HOCKEY_PREGAME_MS,
    endMs: timeline.endMs,
    buildScoreboard: (ms, context) => buildHockeyScoreboard(fixture, timeline, ms, context),
    buildSummary: (ms, context) => buildHockeySummary(fixture, timeline, ms, context),
    describe: ms => {
      const index = hockeyPlayedIndexAt(timeline, ms);
      if (index < 0) return 'Pregame';
      if (index === timeline.steps.length - 1) return 'Final';
      const { play } = timeline.steps[index];
      const period = Number(play.period?.number) || 1;
      const periodStatus = { type: play.type?.text ?? play.text };
      if (play.type?.text === 'Period End') return `End of ${getPeriodLabel(league, period, { status: periodStatus, seasonType })}`;
      if (period >= 5) return getPeriodLabel(league, period, { status: periodStatus, seasonType });
      return `${getPeriodLabel(league, period, { short: true, status: periodStatus, seasonType })} ${remainingClock(play)} · ${play.awayScore ?? 0}–${play.homeScore ?? 0}`;
    },
    markers: {
      periodLabel: 'Period',
      periods: markers.periods,
      groups: [
        { key: 'goals', label: 'Goal', listLabel: 'Goal', items: markers.goals },
        { key: 'penalties', label: 'Penalty', listLabel: 'Penalty', items: markers.penalties },
      ],
    },
  };
};
