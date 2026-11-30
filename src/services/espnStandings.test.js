import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from './apiRequest';
import { fetchEspnStandings } from './espnStandings';

vi.mock('./apiRequest', () => ({ requestJson: vi.fn() }));

const makeGroup = (id, name, teams, children = [], isConference = false) => ({
  id,
  name,
  isConference,
  children,
  standings: {
    entries: teams.map(({ id: teamId, name: teamName, wins, draws = 0, losses, points, percentage, gamesBehind }) => ({
      team: { id: teamId, displayName: teamName },
      stats: [
        { type: 'wins', value: wins },
        { type: 'ties', value: draws },
        { type: 'losses', value: losses },
        { type: 'points', value: points },
        { type: 'winpercent', value: percentage },
        { type: 'gamesbehind', value: gamesBehind },
        { type: 'home_wins', value: 99 },
      ],
    })),
  },
});

describe('fetchEspnStandings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the standings response and selects the matchup team group', async () => {
    requestJson.mockResolvedValue(makeGroup('2', 'Central', [
      { id: '1', name: 'Away Team', wins: 10, losses: 2, percentage: 0.833, gamesBehind: 0 },
      { id: '3', name: 'Other Team', wins: 8, losses: 4, percentage: 0.667, gamesBehind: 2 },
      { id: '2', name: 'Home Team', wins: 6, losses: 6, percentage: 0.5, gamesBehind: 4 },
    ]));

    const groups = await fetchEspnStandings({
      league: 'NBA',
      seasonYear: 2027,
      awayTeam: { id: '1', name: 'Away Team' },
      homeTeam: { id: '2', name: 'Home Team' },
    });

    expect(groups).toEqual([{
      id: '2',
      name: 'Central',
      tableFormat: 'record',
      rows: [
        { id: '1', name: 'Away Team', abbreviation: null, logo: '', rank: 1, wins: 10, draws: 0, losses: 2, gamesPlayed: null, goalDifference: null, points: null, winPercentage: 0.833, gamesBehind: 0, note: null, isMatchupTeam: true },
        { id: '3', name: 'Other Team', abbreviation: null, logo: '', rank: 2, wins: 8, draws: 0, losses: 4, gamesPlayed: null, goalDifference: null, points: null, winPercentage: 0.667, gamesBehind: 2, note: null, isMatchupTeam: false },
        { id: '2', name: 'Home Team', abbreviation: null, logo: '', rank: 3, wins: 6, draws: 0, losses: 6, gamesPlayed: null, goalDifference: null, points: null, winPercentage: 0.5, gamesBehind: 4, note: null, isMatchupTeam: true },
      ],
    }]);
    expect(requestJson).toHaveBeenCalledTimes(1);
    expect(requestJson).toHaveBeenCalledWith(
      expect.stringContaining('/nba/standings?season=2027'),
      expect.any(Object),
    );
  });

  describe('games played and goal difference', () => {
    // The service caches responses by URL, so each test needs its own season.
    let season = 2300;
    const matchup = () => ({
      league: 'BUNDESLIGA1',
      seasonYear: (season += 1),
      awayTeam: { id: '124' },
      homeTeam: { id: '133' },
    });
    const table = entries => ({
      id: '10',
      name: 'German Bundesliga',
      children: [{ id: '1', name: '2026-27 German Bundesliga', standings: { entries } }],
    });
    const entry = (id, name, stats) => ({ team: { id, displayName: name }, stats });

    it('reads gamesplayed and pointdifferential from the ESPN stats', async () => {
      requestJson.mockResolvedValue(table([
        entry('124', 'Borussia Dortmund', [
          { type: 'gamesplayed', value: 11.0, displayValue: '11' },
          { type: 'pointdifferential', value: 9.0, displayValue: '+9' },
          { type: 'points', value: 24.0 },
        ]),
        entry('133', 'Schalke 04', [
          { type: 'gamesplayed', value: 11.0 },
          { type: 'pointdifferential', value: -13.0, displayValue: '-13' },
          { type: 'points', value: 7.0 },
        ]),
      ]));

      const [group] = await fetchEspnStandings(matchup());

      expect(group.rows[0]).toMatchObject({ gamesPlayed: 11, goalDifference: 9, points: 24 });
      expect(group.rows[1]).toMatchObject({ gamesPlayed: 11, goalDifference: -13, points: 7 });
    });

    it('keeps a goal difference of zero', async () => {
      requestJson.mockResolvedValue(table([
        entry('124', 'Borussia Dortmund', [{ type: 'pointdifferential', value: 0 }]),
        entry('133', 'Schalke 04', []),
      ]));

      const [group] = await fetchEspnStandings(matchup());
      expect(group.rows[0].goalDifference).toBe(0);
    });

    it('uses null when the stats are missing', async () => {
      requestJson.mockResolvedValue(table([
        entry('124', 'Borussia Dortmund', []),
        entry('133', 'Schalke 04', [{ type: 'gamesplayed', value: 'n/a' }]),
      ]));

      const [group] = await fetchEspnStandings(matchup());
      expect(group.rows[0]).toMatchObject({ gamesPlayed: null, goalDifference: null });
      expect(group.rows[1]).toMatchObject({ gamesPlayed: null, goalDifference: null });
    });
  });

  describe('qualification and relegation zones', () => {
    // The service caches responses by URL, so each test needs its own season.
    let season = 2400;
    const matchup = () => ({
      league: 'BUNDESLIGA1',
      seasonYear: (season += 1),
      awayTeam: { id: '124' },
      homeTeam: { id: '133' },
    });
    const tableWithNote = note => ({
      id: '10',
      name: 'German Bundesliga',
      children: [{
        id: '1',
        name: '2026-27 German Bundesliga',
        standings: {
          entries: [
            { team: { id: '124', displayName: 'Borussia Dortmund' }, stats: [], ...(note === undefined ? {} : { note }) },
            { team: { id: '133', displayName: 'Schalke 04' }, stats: [] },
          ],
        },
      }],
    });

    it('reads the zone colour and description from the ESPN note', async () => {
      requestJson.mockResolvedValue(tableWithNote({ color: '#81D6AC', description: 'Champions League', rank: 1 }));

      const [group] = await fetchEspnStandings(matchup());

      expect(group.rows[0].note).toEqual({ color: '#81D6AC', description: 'Champions League' });
      expect(group.rows[1].note).toBeNull();
    });

    it('accepts short hex colours and trims whitespace', async () => {
      requestJson.mockResolvedValue(tableWithNote({ color: ' #abc ', description: '  Europa League  ' }));

      const [group] = await fetchEspnStandings(matchup());
      expect(group.rows[0].note).toEqual({ color: '#abc', description: 'Europa League' });
    });

    it.each([
      ['a named colour', { color: 'red', description: 'Relegation' }],
      ['a CSS function', { color: 'rgb(0, 0, 0)', description: 'Relegation' }],
      ['a value that tries to inject CSS', { color: '#fff; background: url(//evil.example/x)', description: 'Relegation' }],
      ['a url()', { color: 'url(https://evil.example/x.png)', description: 'Relegation' }],
      ['a non-string colour', { color: 123, description: 'Relegation' }],
      ['a missing colour', { description: 'Relegation' }],
      ['a missing description', { color: '#FF7F84' }],
      ['a blank description', { color: '#FF7F84', description: '   ' }],
      ['a non-string description', { color: '#FF7F84', description: { text: 'x' } }],
      ['a note that is not an object', 'Relegation'],
    ])('ignores %s', async (_label, note) => {
      requestJson.mockResolvedValue(tableWithNote(note));

      const [group] = await fetchEspnStandings(matchup());
      expect(group.rows[0].note).toBeNull();
    });
  });

  describe('team logos and abbreviations', () => {
    const standingsWithTeam = team => ({
      id: '2',
      name: 'Central',
      standings: {
        entries: [
          { team: { id: '1', displayName: 'Away Team', ...team }, stats: [] },
          { team: { id: '2', displayName: 'Home Team' }, stats: [] },
        ],
      },
    });
    // The service caches responses by URL, so each test needs its own season.
    let season = 2100;
    const nextMatchup = () => ({
      league: 'NBA',
      seasonYear: (season += 1),
      awayTeam: { id: '1' },
      homeTeam: { id: '2' },
    });

    it('passes through the abbreviation and the first https logo', async () => {
      requestJson.mockResolvedValue(standingsWithTeam({
        abbreviation: 'AWY',
        logos: [{ href: 'https://a.espncdn.com/logo-1.png' }, { href: 'https://a.espncdn.com/logo-2.png' }],
      }));

      const [group] = await fetchEspnStandings(nextMatchup());

      expect(group.rows[0]).toMatchObject({ abbreviation: 'AWY', logo: 'https://a.espncdn.com/logo-1.png' });
      expect(group.rows[1]).toMatchObject({ abbreviation: null, logo: '' });
    });

    it('falls back to a single logo field', async () => {
      requestJson.mockResolvedValue(standingsWithTeam({ logo: 'https://a.espncdn.com/single.png' }));

      const [group] = await fetchEspnStandings(nextMatchup());
      expect(group.rows[0].logo).toBe('https://a.espncdn.com/single.png');
    });

    it.each([
      ['an http logo', { logos: [{ href: 'http://a.espncdn.com/insecure.png' }] }],
      // eslint-disable-next-line no-script-url
      ['a javascript: logo', { logos: [{ href: 'javascript:alert(1)' }] }],
      ['an empty logo list', { logos: [] }],
    ])('drops %s', async (_label, team) => {
      requestJson.mockResolvedValue(standingsWithTeam(team));

      const [group] = await fetchEspnStandings(nextMatchup());
      expect(group.rows[0].logo).toBe('');
    });
  });

  it('expands conference standings to divisions containing the matchup teams', async () => {
    requestJson.mockImplementation(async url => {
      if (url.includes('/nba/standings?season=2029')) {
        return {
          id: '7',
          name: 'NBA',
          children: [
            makeGroup('5', 'Eastern Conference', [
              { id: '5', name: 'Cleveland Cavaliers', wins: 9, losses: 11, percentage: 0.45, gamesBehind: 4 },
              { id: '14', name: 'Miami Heat', wins: 7, losses: 7, percentage: 0.5, gamesBehind: 2 },
            ], [], true),
          ],
          standings: { entries: [] },
        };
      }
      if (url.includes('/nba/standings?group=5&season=2029')) {
        return {
          id: '5',
          name: 'Eastern Conference',
          isConference: true,
          children: [
            makeGroup('2', 'Central', [
              { id: '5', name: 'Cleveland Cavaliers', wins: 9, losses: 11, percentage: 0.45, gamesBehind: 4 },
              { id: '15', name: 'Milwaukee Bucks', wins: 3, losses: 18, percentage: 0.143, gamesBehind: 10.5 },
            ]),
            makeGroup('9', 'Southeast', [
              { id: '14', name: 'Miami Heat', wins: 7, losses: 7, percentage: 0.5, gamesBehind: 2 },
              { id: '30', name: 'Charlotte Hornets', wins: 4, losses: 12, percentage: 0.25, gamesBehind: 6 },
            ]),
          ],
          standings: { entries: [] },
        };
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const groups = await fetchEspnStandings({
      league: 'NBA',
      seasonYear: 2029,
      awayTeam: { id: '14', name: 'Miami Heat' },
      homeTeam: { id: '5', name: 'Cleveland Cavaliers' },
    });

    expect(groups.map(group => group.name)).toEqual(['Central', 'Southeast']);
    expect(groups.find(group => group.name === 'Central').rows[0].isMatchupTeam).toBe(true);
    expect(groups.find(group => group.name === 'Southeast').rows[0].isMatchupTeam).toBe(true);
    expect(requestJson).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['NCAAM', 'mens-college-basketball'],
    ['NCAAW', 'womens-college-basketball'],
  ])('uses the configured standings endpoint for %s', async (league, path) => {
    requestJson.mockResolvedValue(makeGroup('18', 'Conference', [
      { id: '1', name: 'Team One', wins: 1, losses: 0, percentage: 1, gamesBehind: 0 },
      { id: '2', name: 'Team Two', wins: 0, losses: 1, percentage: 0, gamesBehind: 1 },
    ]));

    await fetchEspnStandings({
      league,
      seasonYear: 2027,
      awayTeam: { id: '1' },
      homeTeam: { id: '2' },
    });
    expect(requestJson).toHaveBeenCalledWith(
      expect.stringContaining(`/${path}/standings?season=2027`),
      expect.any(Object),
    );
  });

  it.each([
      {
        league: 'bundesliga1',
        path: 'soccer/ger.1',
        teamIds: ['124', '132'],
        groupName: '2026-27 German Bundesliga',
        groups: [makeGroup('1', '2026-27 German Bundesliga', [
          { id: '124', name: 'Borussia Dortmund', wins: 7, draws: 3, losses: 1, points: 24 },
          { id: '132', name: 'Bayern Munich', wins: 6, draws: 5, losses: 0, points: 23 },
          { id: '129', name: 'Hertha Berlin', wins: 2, draws: 2, losses: 7, points: 8 },
        ])],
      },
      {
        league: 'bundesliga2',
        path: 'soccer/ger.2',
        teamIds: ['129', '10382'],
        groupName: '2026-2027 German 2. Bundesliga',
        groups: [makeGroup('1', '2026-2027 German 2. Bundesliga', [
          { id: '129', name: 'Hertha Berlin', wins: 12, draws: 1, losses: 0, points: 37 },
          { id: '10382', name: '1. FC Magdeburg', wins: 8, draws: 2, losses: 3, points: 26 },
        ])],
      },
      {
        league: 'mls',
        path: 'soccer/usa.1',
        teamIds: ['182', '189'],
        groupName: 'Eastern Conference',
        groups: [
          makeGroup('1', 'Eastern Conference', [
            { id: '182', name: 'Chicago Fire FC', wins: 16, draws: 7, losses: 11, points: 55 },
            { id: '183', name: 'Columbus Crew', wins: 14, draws: 5, losses: 15, points: 47 },
          ]),
          makeGroup('2', 'Western Conference', [
            { id: '189', name: 'LAFC', wins: 20, draws: 8, losses: 6, points: 68 },
            { id: '194', name: 'Seattle Sounders FC', wins: 16, draws: 9, losses: 9, points: 57 },
          ]),
        ],
      },
      {
        league: 'ucl',
        path: 'soccer/uefa.champions',
        teamIds: ['86', '160'],
        groupName: 'League Phase',
        groups: [makeGroup('1', 'League Phase', [
          { id: '86', name: 'Real Madrid', wins: 5, draws: 0, losses: 0, points: 15 },
          { id: '160', name: 'Paris Saint-Germain', wins: 4, draws: 1, losses: 0, points: 13 },
          { id: '124', name: 'Borussia Dortmund', wins: 3, draws: 1, losses: 1, points: 10 },
        ])],
      },
    ])('loads $league standings and extracts soccer points', async ({
      league,
      path,
      teamIds,
      groupName,
      groups,
    }) => {
      requestJson.mockResolvedValue({
        id: 'root',
        name: league,
        children: groups,
      });

      const result = await fetchEspnStandings({
        league,
        seasonYear: 2026,
        awayTeam: { id: teamIds[0] },
        homeTeam: { id: teamIds[1] },
      });

      expect(result.map(group => group.name)).toContain(groupName);
      expect(result.every(group => group.tableFormat === 'points')).toBe(true);
      expect(result.flatMap(group => group.rows).filter(row => row.isMatchupTeam)).toHaveLength(2);
      expect(result.flatMap(group => group.rows).every(row => row.points != null)).toBe(true);
      expect(requestJson).toHaveBeenCalledWith(
        expect.stringContaining(`/${path}/standings?season=2026`),
        expect.any(Object),
      );
    });

  it.each([
    {
      league: 'NFL',
      path: 'football/nfl',
      teamIds: ['2', '30'],
      groupNames: ['AFC East', 'AFC South'],
      response: {
        id: '9',
        name: 'NFL',
        children: [
          makeGroup('8', 'AFC', [
            { id: '2', name: 'Buffalo Bills', wins: 9, losses: 2, percentage: 0.818, gamesBehind: 0 },
            { id: '30', name: 'Jacksonville Jaguars', wins: 6, losses: 6, percentage: 0.5, gamesBehind: 3 },
          ], [], true),
        ],
        standings: { entries: [] },
      },
      expandedResponse: {
        id: '8',
        name: 'AFC',
        isConference: true,
        children: [
          makeGroup('4', 'AFC East', [
            { id: '2', name: 'Buffalo Bills', wins: 9, losses: 2, percentage: 0.818, gamesBehind: 0 },
            { id: '3', name: 'New England Patriots', wins: 3, losses: 9, percentage: 0.25, gamesBehind: 6 },
          ]),
          makeGroup('13', 'AFC South', [
            { id: '30', name: 'Jacksonville Jaguars', wins: 6, losses: 6, percentage: 0.5, gamesBehind: 0 },
            { id: '34', name: 'Houston Texans', wins: 5, losses: 7, percentage: 0.417, gamesBehind: 1 },
          ]),
        ],
        standings: { entries: [] },
      },
    },
    {
      league: 'NHL',
      path: 'hockey/nhl',
      teamIds: ['2', '7'],
      groupNames: ['Atlantic Division', 'Metropolitan Division'],
      response: {
        id: '9',
        name: 'NHL',
        children: [
          makeGroup('7', 'Eastern Conference', [
            { id: '2', name: 'Buffalo Sabres', wins: 8, losses: 4, percentage: 0.667, gamesBehind: 0 },
            { id: '7', name: 'Carolina Hurricanes', wins: 9, losses: 3, percentage: 0.75, gamesBehind: 0 },
          ], [], null),
        ],
        standings: { entries: [] },
      },
      expandedResponse: {
        id: '7',
        name: 'Eastern Conference',
        isConference: null,
        children: [
          makeGroup('32', 'Atlantic Division', [
            { id: '2', name: 'Buffalo Sabres', wins: 8, losses: 4, percentage: 0.667, gamesBehind: 0 },
            { id: '20', name: 'Tampa Bay Lightning', wins: 7, losses: 5, percentage: 0.583, gamesBehind: 1 },
          ]),
          makeGroup('33', 'Metropolitan Division', [
            { id: '7', name: 'Carolina Hurricanes', wins: 9, losses: 3, percentage: 0.75, gamesBehind: 0 },
            { id: '12', name: 'New Jersey Devils', wins: 7, losses: 5, percentage: 0.583, gamesBehind: 2 },
          ]),
        ],
        standings: { entries: [] },
      },
    },
  ])('expands $league conference standings into matchup divisions', async ({
    league,
    path,
    teamIds,
    groupNames,
    response,
    expandedResponse,
  }) => {
    requestJson.mockImplementation(async url => (
      url.includes('?group=')
        ? expandedResponse
        : response
    ));

    const groups = await fetchEspnStandings({
      league,
      seasonYear: 2026,
      awayTeam: { id: teamIds[0] },
      homeTeam: { id: teamIds[1] },
    });

    expect(groups.map(group => group.name)).toEqual(groupNames);
    expect(groups.every(group => group.rows.some(row => row.isMatchupTeam))).toBe(true);
    expect(requestJson).toHaveBeenCalledWith(
      expect.stringContaining(`/${path}/standings?season=2026`),
      expect.any(Object),
    );
    expect(requestJson).toHaveBeenCalledTimes(2);
  });

  it('rejects unsupported leagues, missing season years, and missing team IDs', async () => {
    await expect(fetchEspnStandings({ league: 'BL3' })).rejects.toThrow(
      'Standings are not available for BL3.',
    );
    await expect(fetchEspnStandings({
      league: 'NBA',
      awayTeam: { id: '1' },
      homeTeam: { id: '2' },
    })).rejects.toThrow('season year is missing');
    await expect(fetchEspnStandings({
      league: 'NBA',
      seasonYear: 2027,
      awayTeam: { id: '1' },
    })).rejects.toThrow('team IDs are missing');
    expect(requestJson).not.toHaveBeenCalled();
  });
});
