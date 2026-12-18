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
  bundesliga1: `${ESPN_SITE_API_BASE_URL}/soccer/ger.1/scoreboard`,
  bundesliga2: `${ESPN_SITE_API_BASE_URL}/soccer/ger.2/scoreboard`,
  dfb_pokal: `${ESPN_SITE_API_BASE_URL}/soccer/ger.dfb_pokal/scoreboard`,
  ucl: `${ESPN_SITE_API_BASE_URL}/soccer/uefa.champions/scoreboard`,
  fifa_world: `${ESPN_SITE_API_BASE_URL}/soccer/fifa.world/scoreboard`,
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

// League color themes - consolidated and organized
export const LEAGUE_COLORS = {
  nfl: {
    primary: '#013369',
    secondary: '#D50A0A',
    accent: '#FFB612',
    background: '#f0f8ff'
  },
  nhl: {
    primary: '#7B3FBF',
    secondary: '#C8102E',
    accent: '#FCB514',
    background: '#f0f8ff'
  },
  del: {
    primary: '#003A70',
    secondary: '#FFFFFF',
    accent: '#D71920',
    background: '#f0f8ff'
  },
  del2: {
    primary: '#003A70',
    secondary: '#FFFFFF',
    accent: '#D71920',
    background: '#f0f8ff'
  },
  fcs: {
    primary: '#8B0000',
    secondary: '#FFD700',
    accent: '#228B22',
    background: '#f0f8ff'
  },
  fbs: {
    primary: '#FF8C00',
    secondary: '#4169E1',
    accent: '#32CD32',
    background: '#f0f8ff'
  },
  mlb: {
    primary: '#002D72',
    secondary: '#D50032',
    accent: '#FFFFFF',
    background: '#f0f8ff'
  },
  wbc: {
    primary: '#001F4D',
    secondary: '#E53A23',
    accent: '#FFD700',
    background: '#f0f8ff'
  },
  bundesliga1: {
    primary: '#D20515',
    secondary: '#000000',
    accent: '#FFCC02',
    background: '#f0f8ff'
  },
  bundesliga2: {
    primary: '#005CA9',
    secondary: '#FFFFFF',
    accent: '#E30613',
    background: '#f0f8ff'
  },
  bl3: {
    primary: '#008751',
    secondary: '#FFFFFF',
    accent: '#FFD700',
    background: '#f0f8ff'
  },
  dfb_pokal: {
    primary: '#008751',
    secondary: '#FFFFFF',
    accent: '#FFD700',
    background: '#f0f8ff'
  },
  ucl: {
    primary: '#1B1E3C',
    secondary: '#FFFFFF',
    accent: '#FFD700',
    background: '#f0f8ff'
  },
  fifa_world: {
    primary: '#1B1E3C',
    secondary: '#FFFFFF',
    accent: '#FFD700',
    background: '#f0f8ff'
  },
  nba: {
    primary: '#614304',
    secondary: '#FFFFFF',
    accent: '#FFFFFF',
    background: '#f0f8ff'
  },
  mls: {
    primary: '#D20515',
    secondary: '#000000',
    accent: '#FFCC02',
    background: '#f0f8ff'
  },
  ncaaw: {
    primary: '#614304',
    secondary: '#FFFFFF',
    accent: '#E30613',
    background: '#f0f8ff'
  },
  ncaam: {
    primary: '#614304',
    secondary: '#FFFFFF',
    accent: '#E30613',
    background: '#f0f8ff'
  }
};

// Sport groups for UI organization
export const SPORT_GROUPS = [
  { sport: 'Football', leagues: ['nfl', 'fbs', 'fcs'] },
  { sport: 'Hockey', leagues: ['nhl', 'del', 'del2'] },
  { sport: 'Baseball', leagues: ['mlb', 'wbc'] },
  { sport: 'Soccer', leagues: ['bundesliga1', 'bundesliga2', 'bl3', 'dfb_pokal', 'ucl', 'fifa_world', 'mls'] },
  { sport: 'Basketball', leagues: ['nba', 'ncaam', 'ncaaw'] }
];

// Available leagues list
export const AVAILABLE_LEAGUES = [
  'nfl', 'fbs', 'fcs', 'nhl', 'del', 'del2', 'mlb', 'wbc',
  'bundesliga1', 'bundesliga2', 'bl3', 'dfb_pokal', 'ucl', 'fifa_world', 'mls',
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
