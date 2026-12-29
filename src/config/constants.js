/**
 * Centralized constants for the Sports Results Application
 * This file consolidates all league configurations, status types, and other constants
 * to eliminate duplication and provide a single source of truth.
 */

// ESPN exposes site and standings APIs under separate versioned paths.
export const ESPN_API_BASE_URL = 'https://site.api.espn.com/apis';
const ESPN_SITE_API_BASE_URL = `${ESPN_API_BASE_URL}/site/v2/sports`;
const ESPN_V2_API_BASE_URL = `${ESPN_API_BASE_URL}/v2/sports`;

// API endpoints for different leagues
export const API_ENDPOINTS = {
  nfl: `${ESPN_SITE_API_BASE_URL}/football/nfl/scoreboard`,
  nhl: `${ESPN_SITE_API_BASE_URL}/hockey/nhl/scoreboard`,
  fcs: `${ESPN_SITE_API_BASE_URL}/football/college-football/scoreboard?groups=81`,
  fbs: `${ESPN_SITE_API_BASE_URL}/football/college-football/scoreboard?groups=80`,
  mlb: `${ESPN_SITE_API_BASE_URL}/baseball/mlb/scoreboard`,
  wbc: `${ESPN_SITE_API_BASE_URL}/baseball/world-baseball-classic/scoreboard`,
  llws: `${ESPN_SITE_API_BASE_URL}/baseball/llb/scoreboard`,
  bundesliga1: `${ESPN_SITE_API_BASE_URL}/soccer/ger.1/scoreboard`,
  bundesliga2: `${ESPN_SITE_API_BASE_URL}/soccer/ger.2/scoreboard`,
  dfb_pokal: `${ESPN_SITE_API_BASE_URL}/soccer/ger.dfb_pokal/scoreboard`,
  ucl: `${ESPN_SITE_API_BASE_URL}/soccer/uefa.champions/scoreboard`,
  fifa_world: `${ESPN_SITE_API_BASE_URL}/soccer/fifa.world/scoreboard`,
  fifa_wwc: `${ESPN_SITE_API_BASE_URL}/soccer/fifa.wwc/scoreboard`,
  uefa_nations: `${ESPN_SITE_API_BASE_URL}/soccer/uefa.nations/scoreboard`,
  wcq_uefa: `${ESPN_SITE_API_BASE_URL}/soccer/fifa.worldq.uefa/scoreboard`,
  uefa_euro: `${ESPN_SITE_API_BASE_URL}/soccer/uefa.euro/scoreboard`,
  nba: `${ESPN_SITE_API_BASE_URL}/basketball/nba/scoreboard`,
  ncaaw: `${ESPN_SITE_API_BASE_URL}/basketball/womens-college-basketball/scoreboard?groups=50`,
  ncaam: `${ESPN_SITE_API_BASE_URL}/basketball/mens-college-basketball/scoreboard?groups=50`,
  mls: `${ESPN_SITE_API_BASE_URL}/soccer/usa.1/scoreboard`
};

export const ESPN_STANDINGS_LEAGUES = {
  nba: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/basketball/nba/standings`,
    expandMatchedGroups: true,
    // ESPN does not send the teams in standings order; the NBA ranks by winning percentage.
    sortBy: 'winpercent',
  },
  nfl: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/football/nfl/standings`,
    expandMatchedGroups: true,
  },
  nhl: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/hockey/nhl/standings`,
    expandMatchedGroups: true,
    // Show the conference table next to the divisions, and use the hockey columns and ordering
    // (GP, W, L, OTL, PTS; ranked by points).
    includeConferences: true,
    tableFormat: 'hockey',
    sortBy: 'hockey',
  },
  bundesliga1: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/ger.1/standings`,
    tableFormat: 'points',
  },
  bundesliga2: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/ger.2/standings`,
    tableFormat: 'points',
  },
  mls: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/usa.1/standings`,
    tableFormat: 'points',
  },
  ucl: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/uefa.champions/standings`,
    tableFormat: 'points',
  },
  fifa_world: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/fifa.world/standings`,
    tableFormat: 'points',
  },
  fifa_wwc: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/fifa.wwc/standings`,
    tableFormat: 'points',
  },
  uefa_nations: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/uefa.nations/standings`,
    tableFormat: 'points',
  },
  wcq_uefa: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/fifa.worldq.uefa/standings`,
    tableFormat: 'points',
  },
  uefa_euro: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/soccer/uefa.euro/standings`,
    tableFormat: 'points',
  },
  // College sports: conference standings plus the polls (AP Top 25, Coaches, ...) that rank teams.
  // The groups match the ones used for the scoreboards above (80 = FBS, 81 = FCS).
  fbs: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/football/college-football/standings?group=80`,
    rankingsEndpoint: `${ESPN_SITE_API_BASE_URL}/football/college-football/rankings`,
  },
  fcs: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/football/college-football/standings?group=81`,
    rankingsEndpoint: `${ESPN_SITE_API_BASE_URL}/football/college-football/rankings?group=81`,
  },
  ncaam: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/basketball/mens-college-basketball/standings`,
    rankingsEndpoint: `${ESPN_SITE_API_BASE_URL}/basketball/mens-college-basketball/rankings`,
    // ESPN sends conference teams unordered; its own conference seed gives the table order.
    sortBy: 'seed',
    // Show the conference record (what the table is ranked by) instead of the overall record.
    conferenceRecord: true,
  },
  ncaaw: {
    standingsEndpoint: `${ESPN_V2_API_BASE_URL}/basketball/womens-college-basketball/standings`,
    rankingsEndpoint: `${ESPN_SITE_API_BASE_URL}/basketball/womens-college-basketball/rankings`,
    // ESPN sends conference teams unordered; its own conference seed gives the table order.
    sortBy: 'seed',
    conferenceRecord: true,
  },
};

export const OPENLIGADB_LEAGUES = ['bl3', 'del', 'del2'];
export const OPENLIGADB_HOCKEY_LEAGUES = ['del', 'del2'];
export const OPENLIGADB_SHOWSCORRER_LEAGUES = ['bl3'];

// Game status types - consolidated from multiple files
export const STATUS_TYPES = {
  // Ongoing/Live statuses
  ONGOING: new Set([
    'STATUS_IN_PROGRESS',
    'STATUS_HALFTIME',
    'STATUS_HALFTIME_ET',
    'STATUS_OVERTIME',
    'STATUS_FIRST_HALF',
    'STATUS_SECOND_HALF',
    'STATUS_END_OF_REGULATION',
    'STATUS_END_OF_EXTRATIME',
    'STATUS_EXTRA_TIME',
    'STATUS_PENALTIES',
    'STATUS_SHOOTOUT',
    'STATUS_BREAK',
    'STATUS_INTERMISSION',
    'STATUS_END_PERIOD'
  ]),
  
  // Break/Intermission statuses
  IN_BREAK: new Set([
    'STATUS_HALFTIME',
    'STATUS_HALFTIME_ET',
    'STATUS_END_OF_REGULATION',
    'STATUS_END_PERIOD',
    'STATUS_BREAK',
    'STATUS_INTERMISSION'
  ]),
  
  // Final statuses
  FINAL: new Set([
    'STATUS_FINAL',
    'STATUS_FINAL_OT',
    'STATUS_FINAL_SO',
    'STATUS_FINAL_PEN'
  ]),
  
  // Scheduled status
  SCHEDULED: 'STATUS_SCHEDULED'
};

// League information with metadata
export const LEAGUE_INFO = {
  nfl: { 
    name: 'NFL', 
    fullName: 'National Football League', 
    emoji: '🏈', 
    sport: 'Football',
    category: 'professional'
  },
  fbs: { 
    name: 'FBS', 
    fullName: 'College Football FBS Division', 
    emoji: '🏈', 
    sport: 'Football',
    category: 'college'
  },
  fcs: { 
    name: 'FCS', 
    fullName: 'College Football FCS Division', 
    emoji: '🏈', 
    sport: 'Football',
    category: 'college'
  },
  nhl: { 
    name: 'NHL', 
    fullName: 'National Hockey League', 
    emoji: '🏒', 
    sport: 'Hockey',
    category: 'professional'
  },
  del: {
    name: 'DEL',
    fullName: 'Deutsche Eishockey Liga',
    emoji: '🏒',
    sport: 'Hockey',
    category: 'professional'
  },
  del2: {
    name: 'DEL2',
    fullName: 'DEL2',
    emoji: '🏒',
    sport: 'Hockey',
    category: 'professional'
  },
  mlb: { 
    name: 'MLB', 
    fullName: 'Major League Baseball', 
    emoji: '⚾', 
    sport: 'Baseball',
    category: 'professional'
  },
  wbc: {
    name: 'WBC',
    fullName: 'World Baseball Classic',
    emoji: '⚾',
    sport: 'Baseball',
    category: 'international'
  },
  llws: {
    name: 'LLWS',
    fullName: 'Little League World Series',
    emoji: '⚾',
    sport: 'Baseball',
    category: 'youth',
    // ESPN sends no plays, box score or line score for these games (as of 2026), so a detail view
    // would be empty and the tile offers no way into it. The detail view itself stays wired up for
    // this league (see DetailPane): remove this line if ESPN starts publishing the data.
    detailView: false,
    // The round ("Championship", "Double Elimination", ...) is the one piece of context ESPN gives.
    showRoundName: true
  },
  bundesliga1: { 
    name: 'BL1', 
    fullName: 'German Bundesliga 1', 
    emoji: '⚽', 
    sport: 'Soccer',
    category: 'professional'
  },
  bundesliga2: { 
    name: 'BL2', 
    fullName: 'German Bundesliga 2', 
    emoji: '⚽', 
    sport: 'Soccer',
    category: 'professional'
  },
  bl3: {
    name: '3. Liga',
    fullName: 'German 3. Liga',
    emoji: '⚽',
    sport: 'Soccer',
    category: 'professional'
  },
  dfb_pokal: { 
    name: 'DFB', 
    fullName: 'German Cup (DFB Pokal)', 
    emoji: '⚽', 
    sport: 'Soccer',
    category: 'cup'
  },
  ucl: { 
    name: 'UCL', 
    fullName: 'UEFA Champions League', 
    emoji: '⚽', 
    sport: 'Soccer',
    category: 'international'
  },
  fifa_world: {
    name: 'FIFA',
    fullName: 'FIFA World Cup',
    emoji: '⚽',
    sport: 'Soccer',
    category: 'international'
  },
  fifa_wwc: {
    name: 'WWC',
    fullName: 'FIFA Women\'s World Cup',
    emoji: '⚽',
    sport: 'Soccer',
    category: 'international'
  },
  uefa_nations: {
    name: 'UNL',
    fullName: 'UEFA Nations League',
    emoji: '⚽',
    sport: 'Soccer',
    category: 'international'
  },
  wcq_uefa: {
    name: 'WCQ UEFA',
    fullName: 'FIFA World Cup Qualifying - UEFA',
    emoji: '⚽',
    sport: 'Soccer',
    category: 'international'
  },
  uefa_euro: {
    name: 'EURO',
    fullName: 'UEFA European Championship',
    emoji: '⚽',
    sport: 'Soccer',
    category: 'international'
  },
  mls: { 
    name: 'MLS', 
    fullName: 'Major League Soccer', 
    emoji: '⚽', 
    sport: 'Soccer',
    category: 'professional'
  },
  nba: { 
    name: 'NBA', 
    fullName: 'National Basketball Association', 
    emoji: '🏀', 
    sport: 'Basketball',
    category: 'professional'
  },
  ncaaw: { 
    name: 'NCAAW', 
    fullName: 'Womens College Basketball', 
    emoji: '🏀', 
    sport: 'Basketball',
    category: 'college'
  },
  ncaam: { 
    name: 'NCAAM', 
    fullName: 'Mens College Basketball', 
    emoji: '🏀',
    sport: 'Basketball',
    category: 'college'
  }
};

const groupLeaguesBySport = leagues => Object.entries(leagues).reduce((groups, [league, info]) => {
  (groups[info.sport] ??= []).push(league);
  return groups;
}, {});

/** Canonical league membership derived from LEAGUE_INFO, for shared sport-level behavior. */
export const LEAGUES_BY_SPORT = groupLeaguesBySport(LEAGUE_INFO);

const periodFormatsFor = (leagues, format) => Object.fromEntries(
  leagues.map(league => [league, { ...format }])
);

/** Regulation period layouts and standard intermission lengths, keyed by supported league. */
export const LEAGUE_PERIOD_FORMATS = {
  ...periodFormatsFor(LEAGUES_BY_SPORT.Football, {
    unit: 'quarter',
    regulationPeriods: 4,
    periodSeconds: 15 * 60,
  }),
  ...periodFormatsFor(LEAGUES_BY_SPORT.Hockey, {
    unit: 'period',
    regulationPeriods: 3,
    periodSeconds: 20 * 60,
    intermissionSeconds: 17 * 60,
  }),
  ...periodFormatsFor(LEAGUES_BY_SPORT.Baseball, {
    unit: 'inning',
    regulationPeriods: 9,
  }),
  ...periodFormatsFor(LEAGUES_BY_SPORT.Soccer, {
    unit: 'half',
    regulationPeriods: 2,
    periodSeconds: 45 * 60,
  }),
  nba: { unit: 'quarter', regulationPeriods: 4, periodSeconds: 12 * 60, overtimeSeconds: 5 * 60 },
  ncaaw: { unit: 'quarter', regulationPeriods: 4, periodSeconds: 10 * 60, overtimeSeconds: 5 * 60 },
  ncaam: { unit: 'half', regulationPeriods: 2, periodSeconds: 20 * 60, overtimeSeconds: 5 * 60 },
};

/** Explicitly leagues with a reliable halftime marker and a configured typical duration. */
export const HALFTIME_RULES = {
  ...Object.fromEntries(
    LEAGUES_BY_SPORT.Soccer
      .filter(league => league !== 'bl3')
      .map(league => [league, {
        period: 1,
        durationSeconds: 15 * 60,
        endPlayType: 'Halftime',
      }])
  ),
  nfl: {
    period: 2,
    durationSeconds: 13 * 60,
    superBowlDurationSeconds: 30 * 60,
    endPlayType: 'End of Half',
  },
  fbs: { period: 2, durationSeconds: 20 * 60, endPlayType: 'End of Half' },
  fcs: { period: 2, durationSeconds: 20 * 60, endPlayType: 'End of Half' },
  nba: { period: 2, durationSeconds: 15 * 60, endPlayType: 'End Period' },
  ncaaw: { period: 2, durationSeconds: 15 * 60, endPlayType: 'End Period' },
  ncaam: { period: 1, durationSeconds: 15 * 60, endPlayType: 'End Period' },
};

export const DETAIL_CONTENT_LEAGUES = {
  Football: LEAGUES_BY_SPORT.Football,
  Baseball: LEAGUES_BY_SPORT.Baseball,
  Hockey: ['nhl'],
  Basketball: LEAGUES_BY_SPORT.Basketball,
  Soccer: LEAGUES_BY_SPORT.Soccer.filter(league => league !== 'bl3'),
};

export const MAX_HALFTIME_DURATION_SECONDS = Math.max(
  ...Object.values(HALFTIME_RULES).flatMap(rule => [
    rule.durationSeconds,
    rule.superBowlDurationSeconds ?? 0,
  ])
);

/**
 * Team ID namespaces shared across leagues. `scheduleSport` is set only when team schedules can
 * also be combined across the family; college football shares team keys but schedule requests stay
 * league-specific.
 */
export const SHARED_TEAM_ID_FAMILIES = [
  {
    scope: 'soccer',
    scheduleSport: 'Soccer',
    leagues: ['bundesliga1', 'bundesliga2', 'dfb_pokal', 'ucl', 'mls', 'fifa_world', 'uefa_nations', 'wcq_uefa', 'uefa_euro'],
  },
  { scope: 'cfb', leagues: ['fbs', 'fcs'] },
];

// One colour palette per sport, shared by all of its leagues so they cannot drift apart. The league
// pill, tile border and badges are drawn in `primary`. Each palette is the one of the sport's main
// league, and every league gets its own copy (`{ ...THEME }`), so changing one can never change another.
const FOOTBALL_THEME = { // NFL
  primary: '#013369',
  secondary: '#D50A0A',
  accent: '#FFB612',
  background: '#f0f8ff'
};
const HOCKEY_THEME = { // NHL
  primary: '#7B3FBF',
  secondary: '#C8102E',
  accent: '#FCB514',
  background: '#f0f8ff'
};
const BASEBALL_THEME = { // MLB
  primary: '#002D72',
  secondary: '#D50032',
  accent: '#FFFFFF',
  background: '#f0f8ff'
};
const SOCCER_THEME = { // MLS and the German Bundesliga
  primary: '#D20515',
  secondary: '#000000',
  accent: '#FFCC02',
  background: '#f0f8ff'
};
const BASKETBALL_THEME = { // NBA
  primary: '#614304',
  secondary: '#FFFFFF',
  accent: '#FFFFFF',
  background: '#f0f8ff'
};

// League color themes: one palette per sport (see above)
export const LEAGUE_COLORS = {
  // Football
  nfl: { ...FOOTBALL_THEME },
  fbs: { ...FOOTBALL_THEME },
  fcs: { ...FOOTBALL_THEME },
  // Hockey
  nhl: { ...HOCKEY_THEME },
  del: { ...HOCKEY_THEME },
  del2: { ...HOCKEY_THEME },
  // Baseball
  mlb: { ...BASEBALL_THEME },
  wbc: { ...BASEBALL_THEME },
  llws: { ...BASEBALL_THEME },
  // Soccer
  bundesliga1: { ...SOCCER_THEME },
  bundesliga2: { ...SOCCER_THEME },
  bl3: { ...SOCCER_THEME },
  dfb_pokal: { ...SOCCER_THEME },
  ucl: { ...SOCCER_THEME },
  fifa_world: { ...SOCCER_THEME },
  fifa_wwc: { ...SOCCER_THEME },
  uefa_nations: { ...SOCCER_THEME },
  wcq_uefa: { ...SOCCER_THEME },
  uefa_euro: { ...SOCCER_THEME },
  mls: { ...SOCCER_THEME },
  // Basketball
  nba: { ...BASKETBALL_THEME },
  ncaam: { ...BASKETBALL_THEME },
  ncaaw: { ...BASKETBALL_THEME }
};

// Sport groups for UI organization
export const SPORT_GROUPS = [
  { sport: 'Football', leagues: ['nfl', 'fbs', 'fcs'] },
  { sport: 'Hockey', leagues: ['nhl', 'del', 'del2'] },
  { sport: 'Baseball', leagues: ['mlb', 'wbc', 'llws'] },
  // Soccer is split in two selector sections; both keep sport 'Soccer' (emoji, theme), `label` is the heading.
  { sport: 'Soccer', label: 'Club Soccer', leagues: ['bundesliga1', 'bundesliga2', 'bl3', 'dfb_pokal', 'ucl', 'mls'] },
  { sport: 'Soccer', label: 'Nations Soccer', leagues: ['fifa_world', 'fifa_wwc', 'uefa_nations', 'wcq_uefa', 'uefa_euro'] },
  { sport: 'Basketball', leagues: ['nba', 'ncaam', 'ncaaw'] }
];

// Available leagues list
export const AVAILABLE_LEAGUES = [
  'nfl', 'fbs', 'fcs', 'nhl', 'del', 'del2', 'mlb', 'wbc', 'llws',
  'bundesliga1', 'bundesliga2', 'bl3', 'dfb_pokal', 'ucl', 'fifa_world', 'fifa_wwc', 'uefa_nations', 'wcq_uefa', 'uefa_euro', 'mls',
  'nba', 'ncaam', 'ncaaw'
];

export const RANKED_GAME_FILTERS = {
  collegeFootball: {
    label: 'T25 college football only',
    leagues: ['FBS', 'FCS']
  },
  ncaam: {
    label: 'T25 men’s college basketball only',
    leagues: ['NCAAM']
  },
  ncaaw: {
    label: 'T25 women’s college basketball only',
    leagues: ['NCAAW']
  }
};

// Default settings configuration
export const DEFAULT_SETTINGS = {
  refreshInterval: 30,
  selectedLeagues: [
    'nfl', 'fbs', 'fcs', 'nhl', 'mlb', 'wbc',
    'bundesliga1', 'bundesliga2', 'dfb_pokal', 'ucl', 'fifa_world', 'mls',
    'nba', 'ncaam', 'ncaaw'
  ],
  hiddenTeams: [],
  // Team keys (see utils/teamKeys: league + team id, or one shared key for a club that plays in several
  // soccer competitions; like hiddenTeams) whose games get a star, plus the display names
  // remembered for them so the settings list can label a favorite that is not playing today.
  favoriteTeams: [],
  favoriteTeamNames: {},
  showFavoriteTeamsOnly: false,
  colorCoding: true,
  darkMode: false,
  showYesterdayResults: true,
  rankedOnlyFilters: {
    collegeFootball: false,
    ncaam: false,
    ncaaw: false
  }
};

// Update intervals and timing constants
export const TIMING_CONSTANTS = {
  MIN_UPDATE_INTERVAL: 5000, // 5 seconds
  MAX_UPDATE_INTERVAL: 60000, // 60 seconds
  CACHE_EXPIRY: 300000, // 5 minutes
  BATCH_UPDATE_DELAY: 1000, // 1 second
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 2000, // 2 seconds
  MOVE_TO_BOTTOM_DELAY: 2 * 60 * 1000, // 2 minutes
  ANIMATION_DURATION: 15000 // 15 seconds
};

export const API_REQUEST_TIMEOUT_MS = 10000;

export const ANIMATION_DURATIONS = {
  SCORE_CHANGE: 15000,
  STATUS_CHANGE: 10000,
  HIGHLIGHT: 2000,
  TOAST_DEFAULT: 4000,
  MODAL_TRANSITION: 300
};

export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Network error occurred. Please check your connection.',
  API_ERROR: 'Failed to fetch data from the API.',
  VALIDATION_ERROR: 'Validation failed. Please check your input.',
  TIMEOUT_ERROR: 'Request timed out. Please try again.',
  UNKNOWN_ERROR: 'An unknown error occurred.',
  LEAGUE_NOT_SUPPORTED: 'League is not supported.',
  INVALID_GAME_DATA: 'Invalid game data received.'
};

// Utility functions for status checking
export const isGameOngoing = (status) => {
  if (!status || !status.type) return false;
  return STATUS_TYPES.ONGOING.has(status.type);
};

export const isGameInBreak = (status) => {
  if (!status || !status.type) return false;
  return STATUS_TYPES.IN_BREAK.has(status.type);
};

export const isGameFinal = (status) => {
  if (!status || !status.type) return false;
  return STATUS_TYPES.FINAL.has(status.type) || status.completed;
};

export const isGameScheduled = (status) => {
  if (!status || !status.type) return false;
  return status.type === STATUS_TYPES.SCHEDULED;
};

// Get league colors with fallback
export const getLeagueColors = (league) => {
  // Own keys only: API-supplied strings like "__proto__" or "constructor" must not hit Object.prototype.
  const key = typeof league === 'string' ? league.toLowerCase() : '';
  return Object.hasOwn(LEAGUE_COLORS, key) ? LEAGUE_COLORS[key] : LEAGUE_COLORS.nfl;
};

// Get league info with fallback
export const getLeagueInfo = (league) => {
  const key = typeof league === 'string' ? league.toLowerCase() : '';
  return Object.hasOwn(LEAGUE_INFO, key) ? LEAGUE_INFO[key] : LEAGUE_INFO.nfl;
};

/** The sport of a known league, or null when the key is not in the application config. */
export const getLeagueSport = league => {
  const key = typeof league === 'string' ? league.toLowerCase() : '';
  return Object.hasOwn(LEAGUE_INFO, key) ? LEAGUE_INFO[key].sport : null;
};

// The info of a known league, or null. Unlike getLeagueInfo there is no fallback to another league,
// and API-supplied keys such as "__proto__" or "constructor" never reach Object.prototype.
const getOwnLeagueInfo = (league) => {
  const key = typeof league === 'string' ? league.toLowerCase() : '';
  return Object.hasOwn(LEAGUE_INFO, key) ? LEAGUE_INFO[key] : null;
};

/** Whether game tiles of this league offer the detail view: every league does unless it opts out. */
export const hasDetailView = (league) => getOwnLeagueInfo(league)?.detailView !== false;

/** Whether game tiles of this league show the round of the competition ("Championship"). */
export const showsRoundName = (league) => getOwnLeagueInfo(league)?.showRoundName === true;
