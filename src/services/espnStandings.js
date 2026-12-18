import { ESPN_STANDINGS_LEAGUES } from '../config/constants';
import { requestCachedJson } from './cachedJson';
import { safeImageUrl } from '../utils/safeUrl';

const getStatsByType = stats => new Map(
  (Array.isArray(stats) ? stats : []).map(stat => [
    stat.type,
    stat.value == null || !Number.isFinite(Number(stat.value)) ? null : Number(stat.value),
  ]),
);

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

// ESPN marks qualification and relegation places with a note such as
// { color: '#81D6AC', description: 'Champions League' }. The colour ends up in a style
// attribute, so only plain hex colours are accepted.
const getZoneNote = note => {
  const color = typeof note?.color === 'string' ? note.color.trim() : '';
  const description = typeof note?.description === 'string' ? note.description.trim() : '';
  return HEX_COLOR.test(color) && description ? { color, description } : null;
};

// Orders two possibly missing numbers; missing values always sort last.
const compareNumbers = (a, b, direction) => {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return direction === 'asc' ? a - b : b - a;
};

// ESPN does not promise that the entries of a points table arrive in table order, so sort them:
// by ESPN's own `rank` stat when every team has a real one, otherwise by the league's
// tie-breakers. Ties keep the order ESPN sent.
const sortByRankOrTieBreakers = (entries, compareStats) => {
  const keyed = entries.map((entry, index) => ({ entry, index, stats: getStatsByType(entry.stats) }));
  const ranks = keyed.map(item => item.stats.get('rank'));
  const usableRanks = ranks.every(rank => rank != null && rank > 0) && new Set(ranks).size > 1;

  const compare = usableRanks
    ? (a, b) => compareNumbers(a.stats.get('rank'), b.stats.get('rank'), 'asc')
    : compareStats;

  return keyed.sort((a, b) => compare(a, b) || a.index - b.index).map(item => item.entry);
};

const compareStat = (a, b, type, direction) => compareNumbers(a.stats.get(type), b.stats.get(type), direction);

// Soccer: points, then wins, then goal difference.
const sortPointsEntries = entries => sortByRankOrTieBreakers(
  entries,
  (a, b) => compareStat(a, b, 'points', 'desc')
    || compareStat(a, b, 'wins', 'desc')
    || compareStat(a, b, 'pointdifferential', 'desc'),
);

// Hockey: points, then fewer games played, then wins, then goal difference.
const sortHockeyEntries = entries => sortByRankOrTieBreakers(
  entries,
  (a, b) => compareStat(a, b, 'points', 'desc')
    || compareStat(a, b, 'gamesplayed', 'asc')
    || compareStat(a, b, 'wins', 'desc')
    || compareStat(a, b, 'pointdifferential', 'desc'),
);

// Win-loss tables ranked by winning percentage (NBA). Only used for leagues that opt in with
// `sortBy: 'winpercent'`, because other leagues rank by points or their own tie-break rules.
// Ties, and tables where any team has no percentage, keep the order ESPN sent.
const sortWinPercentEntries = entries => {
  const keyed = entries.map((entry, index) => ({ entry, index, stats: getStatsByType(entry.stats) }));
  if (keyed.some(item => item.stats.get('winpercent') == null)) return entries;

  return keyed
    .sort((a, b) => compareNumbers(a.stats.get('winpercent'), b.stats.get('winpercent'), 'desc')
      || compareNumbers(a.stats.get('gamesbehind'), b.stats.get('gamesbehind'), 'asc')
      || compareNumbers(a.stats.get('wins'), b.stats.get('wins'), 'desc')
      || a.index - b.index)
    .map(item => item.entry);
};

// College basketball: ESPN sends a conference's teams in no particular order and shows overall
// records, but ranks the conference by its own `playoffseed` stat (conference record and
// tie-breakers). Only trust it when every team has a distinct seed of 1 or more; otherwise keep
// the order ESPN sent.
const sortSeedEntries = entries => {
  const keyed = entries.map((entry, index) => ({ entry, index, seed: getStatsByType(entry.stats).get('playoffseed') }));
  const seeds = keyed.map(item => item.seed);
  if (!seeds.every(seed => seed != null && Number.isInteger(seed) && seed > 0)
    || new Set(seeds).size !== seeds.length) return entries;

  return keyed.sort((a, b) => a.seed - b.seed || a.index - b.index).map(item => item.entry);
};

const SORTERS = {
  points: sortPointsEntries,
  hockey: sortHockeyEntries,
  winpercent: sortWinPercentEntries,
  seed: sortSeedEntries,
};

// Hockey awards a point for losing in overtime or a shootout. ESPN names that stat differently
// in different places, so accept the known spellings of its type, name and abbreviation.
const OVERTIME_LOSS_NAMES = new Set(['otlosses', 'overtimelosses', 'otloss', 'overtimeloss', 'otl']);

const getOvertimeLosses = entry => {
  const stat = (Array.isArray(entry.stats) ? entry.stats : []).find(item => (
    OVERTIME_LOSS_NAMES.has(String(item?.type ?? '').toLowerCase())
    || OVERTIME_LOSS_NAMES.has(String(item?.name ?? '').toLowerCase())
    || String(item?.abbreviation ?? '').toUpperCase() === 'OTL'
  ));
  const value = Number(stat?.value);
  return stat?.value != null && Number.isFinite(value) ? value : null;
};

// A conference table is ranked by conference play, but ESPN's plain `wins`/`losses`/... are the
// overall record. ESPN also sends the conference record under a `vsconf_` prefix. Use it only when
// every team in the table has one, so a table never mixes conference and overall records.
const CONFERENCE_PREFIX = 'vsconf_';

// Before conference play starts every team is 0-0, which would blank the table: in that case the
// conference record is not used, and the table shows (and is ordered by) the overall record.
const hasConferenceRecord = entries => {
  const played = entries.map(entry => {
    const stats = getStatsByType(entry.stats);
    const wins = stats.get(`${CONFERENCE_PREFIX}wins`);
    const losses = stats.get(`${CONFERENCE_PREFIX}losses`);
    return wins == null || losses == null ? null : wins + losses;
  });
  return played.every(games => games != null) && played.some(games => games > 0);
};

const getStandingRow = (entry, index, matchupTeamIds, prefix = '') => {
  const team = entry.team;
  if (team?.id == null || (!team.displayName && !team.name)) {
    throw new Error('ESPN returned a standings row without team details.');
  }

  const allStats = getStatsByType(entry.stats);
  // Record columns come from the prefixed stats (when requested); everything else is unprefixed.
  const stats = {
    get: type => (['wins', 'losses', 'winpercent', 'gamesbehind'].includes(type)
      ? allStats.get(`${prefix}${type}`)
      : allStats.get(type)),
  };
  const wins = stats.get('wins') ?? null;
  const gamesPlayed = stats.get('gamesplayed') ?? null;
  const overtimeLosses = getOvertimeLosses(entry);
  let losses = stats.get('losses') ?? null;
  // If wins + losses already add up to every game played, ESPN counted the overtime losses in
  // `losses`; take them out so the two are shown separately.
  if (overtimeLosses > 0 && losses != null && wins != null && gamesPlayed != null
    && wins + losses === gamesPlayed) {
    losses -= overtimeLosses;
  }
  return {
    id: String(team.id),
    name: team.displayName || team.name,
    abbreviation: team.abbreviation || null,
    logo: safeImageUrl(team.logos?.[0]?.href ?? team.logo),
    rank: index + 1,
    note: getZoneNote(entry.note),
    wins,
    draws: stats.get('ties') ?? null,
    losses,
    overtimeLosses,
    gamesPlayed,
    goalDifference: stats.get('pointdifferential') ?? null,
    points: stats.get('points') ?? null,
    winPercentage: stats.get('winpercent') ?? null,
    gamesBehind: stats.get('gamesbehind') ?? null,
    isMatchupTeam: matchupTeamIds.has(String(team.id)),
  };
};

const getMatchingStandingsGroups = (group, matchupTeamIds, sortMode, conferenceRecord = false) => {
  const entries = group.standings?.entries;
  if (Array.isArray(entries) && entries.length > 0) {
    const useConferenceRecord = conferenceRecord && hasConferenceRecord(entries);
    // A table that falls back to overall records is ordered by them too, not by ESPN's seed.
    const effectiveSort = conferenceRecord && !useConferenceRecord ? 'winpercent' : sortMode;
    const orderedEntries = SORTERS[effectiveSort] ? SORTERS[effectiveSort](entries) : entries;
    const prefix = useConferenceRecord ? CONFERENCE_PREFIX : '';
    const rows = orderedEntries.map((entry, index) => getStandingRow(entry, index, matchupTeamIds, prefix));
    const childGroups = Array.isArray(group.children)
      ? group.children.flatMap(child => getMatchingStandingsGroups(child, matchupTeamIds, sortMode, conferenceRecord))
      : [];
    if (childGroups.length) return childGroups;
    return rows.some(row => row.isMatchupTeam)
      ? [{
        id: String(group.id),
        name: group.name || group.shortName || 'Standings',
        isConference: group.isConference,
        tableFormat: group.tableFormat,
        rows,
      }]
      : [];
  }

  if (Array.isArray(group.children) && group.children.length > 0) {
    return group.children.flatMap(child => getMatchingStandingsGroups(child, matchupTeamIds, sortMode, conferenceRecord));
  }

  if (Array.isArray(entries)) return [];
  throw new Error(`ESPN returned invalid standings for ${group.name || group.id || 'this group'}.`);
};

export const fetchEspnStandings = async (game, { signal } = {}) => {
  if (!game || typeof game !== 'object') throw new Error('Standings are not available for this game.');

  const league = String(game.league || '').toLowerCase();
  // Own keys only: a league such as "constructor" or "__proto__" must not find Object.prototype.
  const config = Object.hasOwn(ESPN_STANDINGS_LEAGUES, league) ? ESPN_STANDINGS_LEAGUES[league] : null;
  if (!config) throw new Error(`Standings are not available for ${game.league || 'this league'}.`);

  const seasonYear = Number(game.seasonYear);
  if (!Number.isInteger(seasonYear) || seasonYear < 1900) {
    throw new Error('Standings are unavailable because the season year is missing.');
  }

  const matchupTeamIds = new Set(
    [game.awayTeam, game.homeTeam]
      .map(team => team?.id)
      .filter(id => id != null)
      .map(String),
  );
  if (!matchupTeamIds.size || matchupTeamIds.size !== 2) {
    throw new Error('Standings are unavailable because matchup team IDs are missing.');
  }

  const url = new URL(config.standingsEndpoint);
  url.searchParams.set('season', String(seasonYear));
  const data = await requestCachedJson(url.toString(), { signal });
  const tableFormat = config.tableFormat || 'record';
  const sortMode = config.sortBy ?? (tableFormat === 'points' ? 'points' : undefined);
  const conferenceRecord = config.conferenceRecord === true;
  const matchingGroups = getMatchingStandingsGroups(data, matchupTeamIds, sortMode, conferenceRecord)
    .map(group => ({ ...group, tableFormat }));
  if (!matchingGroups.length) {
    throw new Error('ESPN standings did not include either matchup team.');
  }

  const expandedGroups = await Promise.all(matchingGroups.map(async group => {
    if (!config.expandMatchedGroups || group.isConference === false) return group;
    const groupUrl = new URL(config.standingsEndpoint);
    groupUrl.searchParams.set('group', group.id);
    groupUrl.searchParams.set('season', String(seasonYear));
    const groupData = await requestCachedJson(groupUrl.toString(), { signal });
    const childGroups = getMatchingStandingsGroups(groupData, matchupTeamIds, sortMode, conferenceRecord)
      .map(child => ({ ...child, tableFormat }));
    if (!childGroups.length) return [group];
    // Leagues that want it (NHL) show the conference table after its divisions.
    return config.includeConferences ? [...childGroups, group] : childGroups;
  }));

  return [...new Map(expandedGroups.flat().map(group => [group.id, group])).values()]
    .map(({ isConference, ...group }) => group);
};
