import {
  PREGAME_MS, buildScoreboard, buildSummary, buildTimeline, playbackMarkers, playedIndexAt,
} from '../footballReplay';
import { getPeriodLabel } from '../../services/periodLabels';

const ESPN_SPORT_PATH = '/apis/site/v2/sports/football';
const apiSport = league => league === 'fbs' || league === 'fcs' ? 'college-football' : league;

/**
 * Demo adapter for an ESPN football game recorded by scripts/record-demo-fixture.mjs.
 *
 * Every sport provides an object with this shape (see createDemoServer.validateAdapter), so the
 * server, the playback bar and the settings popup never need to know what a drive, a period or a
 * penalty is: they only use `markers` (what can be jumped to) and `describe` (the status line).
 */
export const createFootballAdapter = fixture => {
  const timeline = buildTimeline(fixture);
  const event = fixture.scoreboard.events[0];
  const league = String(fixture.league ?? 'nfl').toLowerCase();
  const pathLeague = apiSport(league);
  const markers = playbackMarkers(fixture, timeline);

  return {
    id: league,
    league,
    label: league.toUpperCase(),
    name: String(event.shortName ?? ''),
    recordedAt: fixture.recordedAt,
    eventId: String(event.id),
    scoreboardPath: `${ESPN_SPORT_PATH}/${pathLeague}/scoreboard`,
    summaryPath: `${ESPN_SPORT_PATH}/${pathLeague}/summary`,
    pregameMs: PREGAME_MS,
    endMs: timeline.endMs,
    buildScoreboard: (ms, context) => buildScoreboard(fixture, timeline, ms, context),
    buildSummary: (ms, context) => buildSummary(fixture, timeline, ms, context),
    describe: ms => {
      const index = playedIndexAt(timeline, ms);
      if (index < 0) return 'Pregame';
      if (index === timeline.steps.length - 1) return 'Final';
      const { play, driveIndex } = timeline.steps[index];
      return `${getPeriodLabel(league, play.period?.number, { short: true }) || '?'} ${play.clock?.displayValue ?? ''} · drive ${driveIndex + 1}/${timeline.driveCount}`;
    },
    markers: {
      periodLabel: 'Quarter',
      periods: markers.quarters,
      // `label` is the short name on the playback bar, `listLabel` the name in the popup.
      groups: [
        { key: 'drives', label: 'Drive', listLabel: 'Drive', items: markers.drives },
        { key: 'scores', label: 'Score', listLabel: 'Scoring play', items: markers.scores },
      ],
    },
  };
};
