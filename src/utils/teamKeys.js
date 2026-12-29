import { SHARED_TEAM_ID_FAMILIES } from '../config/constants';

/**
 * Team keys: how a team is identified for the favorite / hidden team settings.
 *
 * A team key is `${scope}${teamId}` in lower case. By default the scope is the league, so a team is
 * tied to one league (an NBA team is not an NCAAM team, and men's and women's college basketball stay
 * separate even though ESPN reuses the school id for both).
 *
 * Some competitions share one team namespace on ESPN and are the same club in every one of them:
 *   - soccer: Bundesliga, 2. Bundesliga, DFB-Pokal, Champions League, World Cup, Nations League,
 *     European Championship, World Cup qualifying (UEFA), MLS (Bayern Munich is team 132 in all of them, Germany is 481 in
 *     all the men's national team competitions). The Women's World Cup is NOT in this list: its teams
 *     have their own ids, so it keeps league-specific keys like women's college basketball.
 *   - college football: FBS and FCS (a school that moves up keeps its team)
 * Those leagues map to one shared scope, so selecting Bayern once applies in every soccer competition.
 *
 * Keys used to be `${league}${teamId}` (for example `ucl132`). Those are still understood: see
 * normalizeTeamKey.
 */
export const TEAM_SCOPES = Object.fromEntries(
  SHARED_TEAM_ID_FAMILIES.map(({ scope, leagues }) => [scope, leagues])
);

// league -> shared scope. Object.create(null) so API-supplied league names like "__proto__" or
// "constructor" can never resolve to something inherited.
const LEAGUE_TO_SCOPE = Object.create(null);
Object.entries(TEAM_SCOPES).forEach(([scope, leagues]) => {
  leagues.forEach(league => { LEAGUE_TO_SCOPE[league] = scope; });
});

// Longest league name first, so `bundesliga2` is tried before any shorter prefix.
const GROUPED_LEAGUES = Object.keys(LEAGUE_TO_SCOPE).sort((a, b) => b.length - a.length);

const lower = value => String(value ?? '').toLowerCase();

/** The shared scope of a league (`soccer`, `cfb`), or undefined when its teams are league-specific. */
export const getSharedScope = (league) => LEAGUE_TO_SCOPE[lower(league)];

/** The scope a league's team ids live in: a shared scope, or the league itself. */
export const getTeamScope = (league) => {
  const key = lower(league);
  return LEAGUE_TO_SCOPE[key] ?? key;
};

/** The key for a team of a game, e.g. ('UCL', '132') -> 'soccer132'. */
export const getTeamKey = (league, teamId) => `${getTeamScope(league)}${lower(teamId)}`;

/**
 * Bring a stored key to the current format. Old keys of leagues that now share a scope
 * (`ucl132`, `bundesliga1132`, `fbs150`) become `soccer132` / `cfb150`; everything else, including
 * keys that are already current, is returned unchanged (lower-cased).
 */
export const normalizeTeamKey = (storedKey) => {
  const key = lower(storedKey);
  const league = GROUPED_LEAGUES.find(name => key.startsWith(name) && key.length > name.length);
  return league ? `${LEAGUE_TO_SCOPE[league]}${key.slice(league.length)}` : key;
};

/** Normalise a list of stored keys and drop duplicates (old keys of one club collapse into one). */
export const normalizeTeamKeys = (storedKeys) =>
  Array.isArray(storedKeys) ? [...new Set(storedKeys.map(normalizeTeamKey))] : [];

/** Fast "is this team selected" lookup for a stored list. */
export const toTeamKeySet = (storedKeys) => new Set(normalizeTeamKeys(storedKeys));
