import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../apiRequest', () => ({ requestJson: vi.fn() }));

import { requestJson } from '../apiRequest';
import {
  DIRECTORY_LEAGUES,
  TEAM_DIRECTORY_STORAGE_KEY,
  TEAM_DIRECTORY_TTL_MS,
  clearTeamDirectoryCache,
  loadTeamDirectory,
  mergeTeamLists,
  parseTeamList,
  sanitizeTeam,
  searchTeams,
} from '../teamDirectory';

const teamsResponse = (...teams) => ({ sports: [{ leagues: [{ teams: teams.map(team => ({ team })) }] }] });
const standingsResponse = (...conferences) => ({
  children: conferences.map(teams => ({ standings: { entries: teams.map(team => ({ team })) } })),
});
const team = (id, displayName, abbreviation = displayName.slice(0, 3).toUpperCase()) => ({ id, displayName, abbreviation });

const BAYERN = team('132', 'Bayern Munich', 'BAY');
const DUKE = team('150', 'Duke Blue Devils', 'DUKE');

/** Answers each request by URL; unknown URLs return one generic team so every league succeeds. */
const respondByUrl = (overrides = {}) => {
  requestJson.mockImplementation(async (url) => {
    const match = Object.entries(overrides).find(([part]) => url.includes(part));
    if (match) {
      const value = typeof match[1] === 'function' ? match[1](url) : match[1];
      if (value instanceof Error) throw value;
      return value;
    }
    const standings = url.includes('standings');
    const fallback = team(String(url.length), `Team of ${url.slice(-30)}`);
    return standings ? standingsResponse([fallback]) : teamsResponse(fallback);
  });
};

// The shared test setup stubs localStorage with no-op mocks; these tests need one that really stores.
const realLocalStorage = Object.getOwnPropertyDescriptor(window, 'localStorage');
const installMemoryStorage = () => {
  const data = new Map();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => { data.set(key, String(value)); },
      removeItem: key => { data.delete(key); },
      clear: () => data.clear(),
    },
  });
};

beforeEach(() => {
  installMemoryStorage();
  clearTeamDirectoryCache();
  requestJson.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  Object.defineProperty(window, 'localStorage', realLocalStorage);
});

describe('sanitizeTeam', () => {
  it('keeps a normal team and uses the name as abbreviation when there is none', () => {
    expect(sanitizeTeam({ id: 132, displayName: 'Bayern Munich', abbreviation: 'BAY' }))
      .toEqual({ id: '132', name: 'Bayern Munich', abbreviation: 'BAY' });
    expect(sanitizeTeam({ id: '1', displayName: 'Plain' })).toEqual({ id: '1', name: 'Plain', abbreviation: 'Plain' });
  });

  it.each([
    ['null', null],
    ['a string', 'team'],
    ['no id', { displayName: 'X' }],
    ['an object id', { id: {}, displayName: 'X' }],
    ['a path-like id', { id: '../../etc', displayName: 'X' }],
    ['a script id', { id: '<script>', displayName: 'X' }],
    ['an over-long id', { id: '1'.repeat(40), displayName: 'X' }],
    ['no name', { id: '1' }],
    ['a blank name', { id: '1', displayName: '   ' }],
    ['a non-string name', { id: '1', displayName: ['X'] }],
  ])('drops a team with %s', (_label, value) => {
    expect(sanitizeTeam(value)).toBeNull();
  });

  it('bounds and cleans text instead of trusting it', () => {
    const cleaned = sanitizeTeam({ id: '1', displayName: `  ${'A'.repeat(10_000)}\n\tB  `, abbreviation: 'X'.repeat(500) });
    expect(cleaned.name.length).toBeLessThanOrEqual(120);
    expect(cleaned.abbreviation.length).toBeLessThanOrEqual(16);
    expect(cleaned.name).not.toMatch(/[\n\t]/);
  });

  it('keeps hostile text as plain data (React renders it as text)', () => {
    expect(sanitizeTeam({ id: '1', displayName: '<img src=x onerror=alert(1)>' }).name).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('parseTeamList', () => {
  it('reads a ESPN team list and removes duplicates', () => {
    expect(parseTeamList(teamsResponse(BAYERN, BAYERN, DUKE), 'teams').map(item => item.id)).toEqual(['132', '150']);
  });

  it('reads teams out of nested standings conferences', () => {
    const json = { children: [{ children: [{ standings: { entries: [{ team: BAYERN }, { team: null }] } }] }, standingsResponse([DUKE]).children[0]] };
    expect(parseTeamList(json, 'standings').map(item => item.id)).toEqual(['132', '150']);
  });

  it('skips unusable entries but keeps the good ones', () => {
    const json = teamsResponse(BAYERN, { id: '<x>', displayName: 'Bad' }, null, { id: '2' });
    expect(parseTeamList(json, 'teams').map(item => item.id)).toEqual(['132']);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'oops'],
    ['an unrelated object', { hello: 'world' }],
    ['teams that is not a list', { sports: [{ leagues: [{ teams: 'x' }] }] }],
    ['an empty list', teamsResponse()],
    ['a list with only bad entries', teamsResponse({ id: '' }, null)],
  ])('rejects %s', (_label, json) => {
    expect(() => parseTeamList(json, 'teams')).toThrow();
  });

  it('caps an oversized response', () => {
    const many = Array.from({ length: 5000 }, (_, index) => team(String(index), `Team ${index}`));
    expect(parseTeamList(teamsResponse(...many), 'teams').length).toBeLessThanOrEqual(1000);
  });

  it('does not recurse forever on a hostile deeply nested standings response', () => {
    let node = standingsResponse([BAYERN]);
    for (let depth = 0; depth < 5000; depth += 1) node = { children: [node] };
    expect(() => parseTeamList(node, 'standings')).toThrow(); // too deep to reach any team
  });
});

describe('loadTeamDirectory', () => {
  it('requests one list per supported ESPN league and none for OpenLigaDB leagues', async () => {
    respondByUrl();
    await loadTeamDirectory();

    expect(requestJson).toHaveBeenCalledTimes(DIRECTORY_LEAGUES.length);
    expect(DIRECTORY_LEAGUES).not.toEqual(expect.arrayContaining(['bl3', 'del', 'del2']));
    const urls = requestJson.mock.calls.map(([url]) => url);
    expect(urls.every(url => url.startsWith('https://site.api.espn.com/'))).toBe(true);
    expect(urls.filter(url => url.includes('/standings'))).toHaveLength(2); // FBS and FCS
    // lang=en is what makes ESPN's CDN send the CORS header browsers require.
    expect(urls.filter(url => url.endsWith('/teams?limit=500&lang=en')).length).toBe(DIRECTORY_LEAGUES.length - 2);
  });

  it('lists a club once with every competition, and keeps men and women separate', async () => {
    respondByUrl({
      'soccer/ger.1': teamsResponse(BAYERN),
      'soccer/uefa.champions': teamsResponse(BAYERN),
      'soccer/ger.dfb_pokal': teamsResponse(BAYERN),
      'mens-college-basketball': teamsResponse(DUKE),
      'womens-college-basketball': teamsResponse(DUKE),
    });
    const { teams } = await loadTeamDirectory();

    const bayern = teams.filter(item => item.name === 'Bayern Munich');
    expect(bayern).toHaveLength(1);
    expect(bayern[0]).toMatchObject({ id: 'soccer132', league: 'BUNDESLIGA1, DFB_POKAL, UCL' });
    expect(teams.filter(item => item.name === 'Duke Blue Devils').map(item => item.id).sort()).toEqual(['ncaam150', 'ncaaw150']);
  });

  it('uses the cache: a second call makes no requests and storage holds only plain data', async () => {
    respondByUrl();
    await loadTeamDirectory();
    requestJson.mockClear();

    await loadTeamDirectory();
    expect(requestJson).not.toHaveBeenCalled();

    const stored = JSON.parse(localStorage.getItem(TEAM_DIRECTORY_STORAGE_KEY));
    expect(stored.version).toBe(1);
    expect(Object.keys(stored.leagues).sort()).toEqual([...DIRECTORY_LEAGUES].sort());
  });

  it('survives a reload: a fresh memory cache is filled from localStorage', async () => {
    respondByUrl();
    await loadTeamDirectory();
    const saved = localStorage.getItem(TEAM_DIRECTORY_STORAGE_KEY);
    clearTeamDirectoryCache();
    localStorage.setItem(TEAM_DIRECTORY_STORAGE_KEY, saved);
    requestJson.mockClear();

    const { teams } = await loadTeamDirectory();
    expect(requestJson).not.toHaveBeenCalled();
    expect(teams.length).toBeGreaterThan(0);
  });

  it('refetches once the cache is older than a week', async () => {
    respondByUrl();
    const start = 1_700_000_000_000;
    await loadTeamDirectory({ now: start });
    requestJson.mockClear();

    await loadTeamDirectory({ now: start + TEAM_DIRECTORY_TTL_MS + 1 });
    expect(requestJson).toHaveBeenCalledTimes(DIRECTORY_LEAGUES.length);
  });

  it.each([
    ['not JSON', 'not json at all'],
    ['the wrong version', JSON.stringify({ version: 99, leagues: {} })],
    ['null leagues', JSON.stringify({ version: 1, leagues: null })],
    ['a hostile payload', '{"version":1,"leagues":{"__proto__":{"savedAt":1,"teams":[]},"nba":{"savedAt":"now","teams":"x"}}}'],
    ['an array', '[]'],
  ])('ignores corrupt cached data (%s) and just refetches', async (_label, raw) => {
    localStorage.setItem(TEAM_DIRECTORY_STORAGE_KEY, raw);
    respondByUrl();
    const { teams } = await loadTeamDirectory();

    expect(requestJson).toHaveBeenCalledTimes(DIRECTORY_LEAGUES.length);
    expect(teams.length).toBeGreaterThan(0);
    expect(({}).savedAt).toBeUndefined();
  });

  it('re-validates cached teams, so tampered storage cannot inject markup-like ids', async () => {
    const entry = { savedAt: Date.now(), teams: [{ id: '<script>', name: 'Evil' }, { id: '7', name: 'Fine' }] };
    localStorage.setItem(TEAM_DIRECTORY_STORAGE_KEY, JSON.stringify({ version: 1, leagues: { nba: entry } }));
    respondByUrl({ 'basketball/nba/': teamsResponse(team('1', 'Never Used')) });
    const { teams } = await loadTeamDirectory();

    expect(teams.some(item => item.name === 'Evil')).toBe(false);
    expect(teams.some(item => item.id === 'nba7')).toBe(true);
  });

  it('reports a failing league and still returns the others', async () => {
    respondByUrl({ 'basketball/nba/': new Error('boom'), 'soccer/ger.1': { not: 'a team list' } });
    const { teams, failedLeagues } = await loadTeamDirectory();

    expect(failedLeagues).toEqual(['bundesliga1', 'nba']);
    expect(teams.length).toBeGreaterThan(0);
    expect(console.warn).toHaveBeenCalled();
  });

  it('retries only the leagues that failed (the others are cached)', async () => {
    respondByUrl({ 'basketball/nba/': new Error('boom') });
    await loadTeamDirectory();
    requestJson.mockClear();

    respondByUrl();
    const { failedLeagues } = await loadTeamDirectory();
    expect(requestJson).toHaveBeenCalledTimes(1);
    expect(requestJson.mock.calls[0][0]).toContain('basketball/nba/');
    expect(failedLeagues).toEqual([]);
  });

  it('keeps a stale copy when a refresh fails', async () => {
    respondByUrl({ 'basketball/nba/': teamsResponse(team('5', 'Chicago Bulls')) });
    const start = 1_700_000_000_000;
    await loadTeamDirectory({ now: start });

    respondByUrl({ 'basketball/nba/': new Error('down') });
    const { teams, failedLeagues } = await loadTeamDirectory({ now: start + TEAM_DIRECTORY_TTL_MS + 1 });
    expect(failedLeagues).toContain('nba');
    expect(teams.some(item => item.name === 'Chicago Bulls')).toBe(true);
  });

  it('never has more than four requests in flight (polite to the API)', async () => {
    let inFlight = 0;
    let peak = 0;
    requestJson.mockImplementation(async (url) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise(resolve => setTimeout(resolve, 5));
      inFlight -= 1;
      return url.includes('standings') ? standingsResponse([BAYERN]) : teamsResponse(BAYERN);
    });
    await loadTeamDirectory();
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
  });

  it('rejects when cancelled, instead of reporting every league as failed', async () => {
    const controller = new AbortController();
    requestJson.mockImplementation(async () => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(loadTeamDirectory({ signal: controller.signal })).rejects.toThrow();
  });
});

describe('mergeTeamLists', () => {
  it('keeps the first name and combines competitions; old-style ids are treated as the same team', () => {
    const today = [{ id: 'ucl132', name: 'FC Bayern', abbreviation: 'BAY', league: 'UCL' }];
    const all = [{ id: 'soccer132', name: 'Bayern Munich', abbreviation: 'BAY', league: 'BUNDESLIGA1, DFB_POKAL' }];
    const merged = mergeTeamLists(today, all);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ name: 'FC Bayern', league: 'BUNDESLIGA1, DFB_POKAL, UCL' });
  });

  it.each([[undefined], [null], ['x'], [[null, 5, {}, { id: 3 }]]])('ignores malformed list %j', (list) => {
    expect(mergeTeamLists(list, [{ id: 'nba5', name: 'Bulls', league: 'NBA' }])).toHaveLength(1);
  });
});

describe('searchTeams', () => {
  const teams = [
    { id: 'soccer132', name: 'Bayern Munich', abbreviation: 'BAY', league: 'BUNDESLIGA1, UCL' },
    { id: 'soccer1', name: '1. FC Köln', abbreviation: 'KOE', league: 'BUNDESLIGA1' },
    { id: 'nba5', name: 'Chicago Bulls', abbreviation: 'CHI', league: 'NBA' },
  ];

  it('matches name, abbreviation and competition, ignoring case and accents', () => {
    expect(searchTeams(teams, 'BAYERN').matches.map(item => item.id)).toEqual(['soccer132']);
    expect(searchTeams(teams, 'koln').matches.map(item => item.id)).toEqual(['soccer1']);
    expect(searchTeams(teams, 'chi').matches.map(item => item.id)).toEqual(['nba5']);
    expect(searchTeams(teams, 'ucl').matches.map(item => item.id)).toEqual(['soccer132']);
  });

  it('returns nothing for an empty query and caps long result lists but reports the real total', () => {
    expect(searchTeams(teams, '   ')).toEqual({ matches: [], total: 0 });
    const many = Array.from({ length: 300 }, (_, index) => ({ id: `nba${index}`, name: `Team ${index}`, league: 'NBA' }));
    const result = searchTeams(many, 'team', 100);
    expect(result.matches).toHaveLength(100);
    expect(result.total).toBe(300);
  });

  it.each(['(((', '[a-z]+', '.*', '\\', '<img src=x onerror=alert(1)>', 'x'.repeat(10_000)])(
    'treats %j as plain text (no regex, no errors)', (query) => {
      expect(() => searchTeams(teams, query)).not.toThrow();
    });

  it.each([undefined, null, 'x', {}])('tolerates a malformed team list %j', (value) => {
    expect(searchTeams(value, 'a')).toEqual({ matches: [], total: 0 });
  });
});
