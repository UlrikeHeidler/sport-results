/**
 * Network stubs and payload builders for the browser smoke tests. ESPN and OpenLigaDB are answered
 * inside the browser, so nothing here depends on the real services or on today's real fixtures.
 */

// Must match `timezoneId` in playwright.config.js: the app buckets days in the browser's time zone.
export const TEST_TIME_ZONE = 'Europe/Berlin';

/** YYYYMMDD in the test time zone, the format the app sends to ESPN. */
export const dateKey = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: TEST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date).replaceAll('-', '');

export const daysAgo = days => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const STATUS = {
  scheduled: { type: { name: 'STATUS_SCHEDULED', completed: false, state: 'pre' } },
  live: { type: { name: 'STATUS_IN_PROGRESS', completed: false, state: 'in' }, displayClock: '5:00', period: 2 },
  final: { type: { name: 'STATUS_FINAL', completed: true, state: 'post' } },
};

const competitor = (id, homeAway, name, abbreviation, score) => ({
  id: String(id),
  homeAway,
  score: String(score),
  winner: false,
  team: { id: String(id), displayName: name, name, abbreviation, logo: '' },
});

/** One ESPN scoreboard event. `series`/`note` make it a playoff game. */
export const espnEvent = ({
  id,
  status = 'scheduled',
  home = { id: 1, name: 'Home Team', abbreviation: 'HOM' },
  away = { id: 2, name: 'Away Team', abbreviation: 'AWY' },
  score = [0, 0],
  seasonSlug = 'regular-season',
  seasonType = 2,
  series = null,
  note = null,
  date = new Date(),
}) => ({
  id: String(id),
  date: date.toISOString(),
  season: { year: date.getUTCFullYear(), type: seasonType, slug: seasonSlug },
  competitions: [{
    status: STATUS[status],
    competitors: [
      competitor(away.id, 'away', away.name, away.abbreviation, score[0]),
      competitor(home.id, 'home', home.name, home.abbreviation, score[1]),
    ],
    ...(series ? { series } : {}),
    notes: note ? [{ type: 'event', text: note }] : [],
    venue: { fullName: 'Test Arena' },
  }],
});

const LEAGUE_BY_PATH = [
  ['basketball/nba/', 'nba'],
  ['hockey/nhl/', 'nhl'],
  ['soccer/usa.1/', 'mls'],
  ['baseball/mlb/', 'mlb'],
  ['football/nfl/', 'nfl'],
];

const CORS = { 'access-control-allow-origin': '*' };
const json = body => ({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });

/**
 * Answer every ESPN request. `scoreboards` maps a league key to the events returned for TODAY
 * (any other date is empty). Leagues listed in `failing` get a dropped connection instead.
 */
export const stubEspn = async (page, { scoreboards = {}, failing = [], failuresSeen = [] } = {}) => {
  const today = dateKey();
  await page.route(/site\.api\.espn\.com/, route => {
    const url = new URL(route.request().url());
    const league = LEAGUE_BY_PATH.find(([fragment]) => url.pathname.includes(fragment))?.[1] ?? 'other';

    if (!url.pathname.endsWith('/scoreboard')) return route.fulfill(json({}));
    if (failing.includes(league)) {
      failuresSeen.push(league);
      return route.abort('failed');
    }
    const events = url.searchParams.get('dates') === today ? (scoreboards[league] ?? []) : [];
    return route.fulfill(json({ events, leagues: [{ season: { year: new Date().getUTCFullYear() } }] }));
  });
};

/** A finished OpenLigaDB match for the given moment. */
export const openLigaMatch = (id, when) => ({
  matchID: id,
  matchDateTimeUTC: when.toISOString(),
  matchIsFinished: true,
  team1: { teamId: 1, teamName: 'Home FC', shortName: 'Home', teamIconUrl: '' },
  team2: { teamId: 2, teamName: 'Away FC', shortName: 'Away', teamIconUrl: '' },
  matchResults: [{ resultTypeKind: 'After90Minutes', resultOrderID: 1, pointsTeam1: 2, pointsTeam2: 1 }],
  goals: [],
  lastUpdateDateTime: when.toISOString(),
});

export const stubOpenLigaDb = async (page, matches) => {
  await page.route(/api\.openligadb\.de/, route => route.fulfill(json(matches)));
};

/** Saved settings, the OpenLigaDB opt-in cookie and a fast refresh interval. */
export const seedApp = async (context, { leagues, favoriteTeams = [], openLigaDb = false }) => {
  await context.addInitScript(settings => {
    localStorage.setItem('sportsAppSettings', JSON.stringify(settings));
  }, { refreshInterval: 15, selectedLeagues: leagues, favoriteTeams });
  if (openLigaDb) {
    await context.addCookies([{ name: 'openLigaDbEnabled', value: 'true', url: 'http://localhost:5173/' }]);
  }
};
