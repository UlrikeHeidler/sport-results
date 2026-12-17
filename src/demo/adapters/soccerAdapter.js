import {
  SOCCER_PREGAME_MS, buildSoccerScoreboard, buildSoccerSummary, buildSoccerTimeline, soccerMarkers,
} from '../soccerReplay';

const ESPN_SPORT_PATH = '/apis/site/v2/sports/soccer/usa.1';

/** Demo adapter for an ESPN soccer match recorded by scripts/record-demo-fixture.mjs. */
export const createSoccerAdapter = fixture => {
  const timeline = buildSoccerTimeline(fixture);
  const event = fixture.scoreboard.events[0];
  const league = String(fixture.league ?? 'mls').toLowerCase();
  const markers = soccerMarkers(timeline);

  let adapter;
  const describe = ms => {
    if (ms < 0) return 'Pregame';
    if (ms >= timeline.endMs) return 'Full time';
    const status = adapter.buildScoreboard(ms, { kickoffDate: '' }).events[0].status;
    if (status.type.state === 'pre') return 'Pregame';
    return status.type.name === 'STATUS_HALFTIME' ? 'Halftime' : `${status.displayClock} · ${status.period === 2 ? '2nd' : '1st'} half`;
  };

  adapter = {
    id: league,
    league,
    label: league.toUpperCase(),
    name: String(event.shortName ?? ''),
    recordedAt: fixture.recordedAt,
    eventId: String(event.id),
    scoreboardPath: `${ESPN_SPORT_PATH}/scoreboard`,
    summaryPath: `${ESPN_SPORT_PATH}/summary`,
    pregameMs: SOCCER_PREGAME_MS,
    endMs: timeline.endMs,
    buildScoreboard: (ms, context) => buildSoccerScoreboard(fixture, timeline, ms, context),
    buildSummary: (ms, context) => buildSoccerSummary(fixture, timeline, ms, context),
    describe,
    markers: {
      periodLabel: 'Phase',
      periods: markers.phases,
      groups: [
        { key: 'goals', label: 'Goal', listLabel: 'Goal', items: markers.goals },
        { key: 'cards', label: 'Card', listLabel: 'Card', items: markers.cards },
        { key: 'substitutions', label: 'Sub', listLabel: 'Substitution', items: markers.substitutions },
      ],
    },
  };
  return adapter;
};
