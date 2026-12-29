import {
  BASKETBALL_PREGAME_MS, basketballMarkers, basketballPlayedIndexAt, buildBasketballScoreboard,
  buildBasketballSummary, buildBasketballTimeline,
} from '../basketballReplay';
import { getPeriodLabel } from '../../services/periodLabels';

const ESPN_SPORT_PATH = '/apis/site/v2/sports/basketball';
const apiSport = league => ({
  ncaam: 'mens-college-basketball',
  ncaaw: 'womens-college-basketball',
}[league] ?? league);

/** Demo adapter for an ESPN basketball game recorded by scripts/record-demo-fixture.mjs. */
export const createBasketballAdapter = fixture => {
  const timeline = buildBasketballTimeline(fixture);
  const event = fixture.scoreboard.events[0];
  const league = String(fixture.league ?? 'nba').toLowerCase();
  const pathLeague = apiSport(league);
  const markers = basketballMarkers(timeline, league);

  return {
    id: league,
    league,
    label: league.toUpperCase(),
    name: String(event.shortName ?? ''),
    recordedAt: fixture.recordedAt,
    eventId: String(event.id),
    scoreboardPath: `${ESPN_SPORT_PATH}/${pathLeague}/scoreboard`,
    summaryPath: `${ESPN_SPORT_PATH}/${pathLeague}/summary`,
    pregameMs: BASKETBALL_PREGAME_MS,
    endMs: timeline.endMs,
    buildScoreboard: (ms, context) => buildBasketballScoreboard(fixture, timeline, ms, context),
    buildSummary: (ms, context) => buildBasketballSummary(fixture, timeline, ms, context),
    describe: ms => {
      const index = basketballPlayedIndexAt(timeline, ms);
      if (index < 0) return 'Pregame';
      if (index === timeline.steps.length - 1) return 'Final';
      const { play } = timeline.steps[index];
      const period = Number(play.period?.number) || 1;
      if (play.type?.text === 'End Period') {
        return period === 2 && league !== 'ncaaw'
          ? 'Halftime'
          : `End of ${getPeriodLabel(league, period, { short: true })}`;
      }
      return `${getPeriodLabel(league, period, { short: true })} ${play.clock?.displayValue ?? ''} · ${play.awayScore ?? 0}–${play.homeScore ?? 0}`;
    },
    markers: {
      periodLabel: league === 'ncaam' ? 'Half' : 'Quarter',
      periods: markers.periods,
      groups: [
        { key: 'scores', label: 'Score', listLabel: 'Scoring play', items: markers.scores },
        { key: 'timeouts', label: 'Timeout', listLabel: 'Timeout', items: markers.timeouts },
      ],
    },
  };
};
