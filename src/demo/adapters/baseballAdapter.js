import {
  BASEBALL_PREGAME_MS, baseballMarkers, baseballPlayedIndexAt, buildBaseballScoreboard,
  buildBaseballSummary, buildBaseballTimeline, halfLabel,
} from '../baseballReplay';

const ESPN_SPORT_PATH = '/apis/site/v2/sports/baseball';

/** Demo adapter for an ESPN baseball game recorded by scripts/record-demo-fixture.mjs. */
export const createBaseballAdapter = fixture => {
  const timeline = buildBaseballTimeline(fixture);
  const event = fixture.scoreboard.events[0];
  const league = String(fixture.league ?? 'mlb').toLowerCase();
  const markers = baseballMarkers(timeline);

  return {
    id: league,
    league,
    label: league.toUpperCase(),
    name: String(event.shortName ?? ''),
    recordedAt: fixture.recordedAt,
    eventId: String(event.id),
    scoreboardPath: `${ESPN_SPORT_PATH}/${league}/scoreboard`,
    summaryPath: `${ESPN_SPORT_PATH}/${league}/summary`,
    pregameMs: BASEBALL_PREGAME_MS,
    endMs: timeline.endMs,
    buildScoreboard: (ms, context) => buildBaseballScoreboard(fixture, timeline, ms, context),
    buildSummary: (ms, context) => buildBaseballSummary(fixture, timeline, ms, context),
    describe: ms => {
      const index = baseballPlayedIndexAt(timeline, ms);
      if (index < 0) return 'Pregame';
      if (index === timeline.steps.length - 1) return 'Final';
      const { play } = timeline.steps[index];
      return `${halfLabel(play)} · ${play.awayScore ?? 0}–${play.homeScore ?? 0}`;
    },
    markers: {
      periodLabel: 'Inning',
      periods: markers.periods,
      groups: [
        { key: 'runs', label: 'Run', listLabel: 'Run', items: markers.runs },
        { key: 'hits', label: 'Hit', listLabel: 'Hit', items: markers.hits },
        { key: 'strikeouts', label: 'K', listLabel: 'Strikeout', items: markers.strikeouts },
      ],
    },
  };
};
