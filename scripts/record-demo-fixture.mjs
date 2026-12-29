/**
 * Records a finished ESPN game as a demo-mode fixture (dev only, see src/demo/).
 *
 *   npm run demo:record                              # all sports: the newest finished game of each
 *   npm run demo:record -- --sport hockey            # one sport (football | ncaaf | hockey | hockey-shootout | soccer | basketball | ncaam | ncaaw | baseball)
 *   npm run demo:record -- --sport soccer --event 401937455
 *   npm run demo:record -- --sport ncaam --event 401920910
 *   npm run demo:record -- --sport soccer --days 90  # look further back (MLS has an offseason)
 *
 * Writes src/demo/fixtures/<sport>.json: the scoreboard event plus the summary (plays, drives,
 * boxscore, ...) trimmed to the fields the app reads. Re-run it whenever ESPN changes its payloads;
 * `npm run test:ci` feeds the fixtures through the real normalizers, so a stale one fails there.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_API = 'https://site.api.espn.com/apis/site/v2/sports';
const FIXTURE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src/demo/fixtures');

// Per sport: where ESPN serves it, which summary fields the UI reads (the rest, such as news and
// videos, only adds weight), and what a usable recording must contain.
const SPORTS = {
  football: {
    league: 'nfl',
    path: 'football/nfl',
    defaultDays: 10,
    keys: ['boxscore', 'drives', 'scoringPlays', 'winprobability', 'header', 'gameInfo', 'format', 'leaders'],
    check: summary => ((summary.drives?.previous?.length ?? 0) >= 10 ? null : 'needs at least 10 drives'),
  },
  hockey: {
    league: 'nhl',
    path: 'hockey/nhl',
    defaultDays: 10,
    keys: ['boxscore', 'plays', 'header', 'gameInfo', 'format'],
    check: summary => ((summary.plays?.length ?? 0) >= 100 ? null : 'needs at least 100 plays'),
  },
  basketball: {
    league: 'nba',
    path: 'basketball/nba',
    defaultDays: 14,
    keys: ['boxscore', 'plays', 'winprobability', 'header', 'gameInfo', 'format'],
    check: summary => ((summary.plays?.length ?? 0) >= 100 ? null : 'needs at least 100 plays'),
  },
  ncaaf: {
    league: 'fbs',
    path: 'football/college-football',
    scoreboardQuery: '&groups=80',
    defaultDays: 45,
    keys: ['boxscore', 'drives', 'scoringPlays', 'winprobability', 'header', 'gameInfo', 'format', 'leaders'],
    check: summary => ((summary.drives?.previous?.length ?? 0) >= 10 ? null : 'needs at least 10 drives'),
  },
  ncaam: {
    league: 'ncaam',
    path: 'basketball/mens-college-basketball',
    scoreboardQuery: '&groups=50',
    defaultDays: 14,
    keys: ['boxscore', 'plays', 'winprobability', 'header', 'gameInfo', 'format'],
    check: summary => ((summary.plays?.length ?? 0) >= 100 ? null : 'needs at least 100 plays'),
  },
  ncaaw: {
    league: 'ncaaw',
    path: 'basketball/womens-college-basketball',
    scoreboardQuery: '&groups=50',
    defaultDays: 14,
    keys: ['boxscore', 'plays', 'winprobability', 'header', 'gameInfo', 'format'],
    check: summary => ((summary.plays?.length ?? 0) >= 100 ? null : 'needs at least 100 plays'),
  },
  'hockey-shootout': {
    league: 'nhl',
    path: 'hockey/nhl',
    defaultDays: 10,
    keys: ['boxscore', 'plays', 'header', 'gameInfo', 'format'],
    check: summary => {
      if ((summary.plays?.length ?? 0) < 100) return 'needs at least 100 plays';
      if (!/\/SO\b/i.test(summary.header?.competitions?.[0]?.status?.type?.detail ?? '')) {
        return 'game must finish in a shootout';
      }
      return summary.plays.some(play => Number(play.period?.number) >= 5 && /shootout/i.test(play.text ?? ''))
        ? null : 'needs shootout play data';
    },
  },
  baseball: {
    league: 'mlb',
    path: 'baseball/mlb',
    // MLB has a long offseason; look back far enough to reach the last games of the season.
    defaultDays: 90,
    // atBats and playsMap point into plays by index, which breaks once plays are cut, so they stay out.
    keys: ['boxscore', 'plays', 'header', 'gameInfo', 'format'],
    check: summary => ((summary.plays?.length ?? 0) >= 100 ? null : 'needs at least 100 plays'),
  },
  soccer: {
    league: 'mls',
    path: 'soccer/usa.1',
    defaultDays: 60,
    keys: ['boxscore', 'rosters', 'keyEvents', 'commentary', 'header', 'gameInfo', 'format'],
    check: summary => ((summary.keyEvents?.length ?? 0) >= 10 && (summary.commentary?.length ?? 0) >= 30
      ? null : 'needs at least 10 key events and 30 commentary entries'),
  },
};

const args = process.argv.slice(2);
const option = name => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};

const getJson = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
};

const dateKey = date => date.toISOString().slice(0, 10).replaceAll('-', '');

const findFinishedEvent = async (sport, days) => {
  for (let offset = 1; offset <= days; offset += 1) {
    const day = new Date(Date.now() - offset * 86_400_000);
    const board = await getJson(`${SITE_API}/${sport.path}/scoreboard?dates=${dateKey(day)}${sport.scoreboardQuery ?? ''}`);
    for (const event of board.events ?? []) {
      if (!event.status?.type?.completed) continue;
      // The first finished game may be thin (no play-by-play); keep looking until one passes.
      const summary = await getJson(`${SITE_API}/${sport.path}/summary?event=${event.id}`);
      if (!sport.check(summary)) return { event, board, summary };
    }
  }
  throw new Error(`No usable finished game found in the last ${days} days. Pass --event <id> or --days <n>.`);
};

const findEventById = async (sport, id) => {
  if (!/^\d{6,12}$/.test(id)) throw new Error('--event must be a numeric ESPN event id.');
  const summary = await getJson(`${SITE_API}/${sport.path}/summary?event=${id}`);
  const date = summary.header?.competitions?.[0]?.date;
  if (!date) throw new Error('Summary has no date; cannot locate the scoreboard event.');
  // ESPN files an evening game under the US date, which can be the day before its UTC date.
  for (const offset of [0, -1, 1]) {
    const day = new Date(new Date(date).getTime() + offset * 86_400_000);
    const board = await getJson(`${SITE_API}/${sport.path}/scoreboard?dates=${dateKey(day)}${sport.scoreboardQuery ?? ''}`);
    const event = (board.events ?? []).find(item => item.id === id);
    if (event) return { event, board, summary };
  }
  throw new Error(`Event ${id} is not on the scoreboard around ${date}.`);
};

const record = async (name, sport, { eventId, days }) => {
  const { event, board, summary } = eventId
    ? await findEventById(sport, eventId)
    : await findFinishedEvent(sport, days ?? sport.defaultDays);

  const problem = sport.check(summary);
  if (problem) throw new Error(`Event ${event.id} is not usable: ${problem}.`);

  const fixture = {
    recordedAt: new Date().toISOString(),
    source: `${SITE_API}/${sport.path}/summary?event=${event.id}`,
    sport: name,
    league: sport.league,
    // Only the league block the normalizer reads (season year); the event list is just this game.
    scoreboard: { leagues: board.leagues?.slice(0, 1) ?? [], events: [event] },
    summary: Object.fromEntries(sport.keys.filter(key => key in summary).map(key => [key, summary[key]])),
  };

  const file = resolve(FIXTURE_DIR, `${name}.json`);
  await mkdir(FIXTURE_DIR, { recursive: true });
  await writeFile(file, `${JSON.stringify(fixture)}\n`);
  console.log(`Recorded ${name}: ${event.shortName} (${event.id}) -> ${file}`);
};

const main = async () => {
  const requested = option('sport');
  const names = requested ? [requested] : Object.keys(SPORTS);
  for (const name of names) {
    if (!Object.hasOwn(SPORTS, name)) throw new Error(`Unknown sport "${name}". Use: ${Object.keys(SPORTS).join(', ')}.`);
  }
  if (option('event') && names.length !== 1) throw new Error('--event needs --sport.');
  const days = option('days') === undefined ? undefined : Number(option('days'));
  if (days !== undefined && !(Number.isInteger(days) && days > 0 && days <= 400)) {
    throw new Error('--days must be a whole number from 1 to 400.');
  }
  for (const name of names) await record(name, SPORTS[name], { eventId: option('event'), days });
};

main().catch(error => {
  console.error(`Recording failed: ${error.message}`);
  process.exitCode = 1;
});
