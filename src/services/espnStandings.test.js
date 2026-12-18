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
        { id: '1', name: 'Away Team', abbreviation: null, logo: '', rank: 1, wins: 10, draws: 0, losses: 2, overtimeLosses: null, gamesPlayed: null, goalDifference: null, points: null, winPercentage: 0.833, gamesBehind: 0, note: null, isMatchupTeam: true },
        { id: '3', name: 'Other Team', abbreviation: null, logo: '', rank: 2, wins: 8, draws: 0, losses: 4, overtimeLosses: null, gamesPlayed: null, goalDifference: null, points: null, winPercentage: 0.667, gamesBehind: 2, note: null, isMatchupTeam: false },
        { id: '2', name: 'Home Team', abbreviation: null, logo: '', rank: 3, wins: 6, draws: 0, losses: 6, overtimeLosses: null, gamesPlayed: null, goalDifference: null, points: null, winPercentage: 0.5, gamesBehind: 4, note: null, isMatchupTeam: true },
      ],
    }]);
    expect(requestJson).toHaveBeenCalledTimes(1);
    expect(requestJson).toHaveBeenCalledWith(
      expect.stringContaining('/nba/standings?season=2027'),
      expect.any(Object),
    );
  });

  describe('table order', () => {
    // The service caches responses by URL, so each test needs its own season.
    let season = 2500;
    const matchup = (league = 'MLS') => ({
      league,
      seasonYear: (season += 1),
      awayTeam: { id: '1' },
      homeTeam: { id: '2' },
    });
    const team = (id, name, stats = {}) => ({
      team: { id: String(id), displayName: name },
      stats: Object.entries(stats).map(([type, value]) => ({ type, value })),
    });
    const conference = entries => ({
      id: '9',
      name: 'MLS',
      children: [{ id: '1', name: 'Eastern Conference', standings: { entries } }],
    });
    const namesIn = async (response, league) => {
      requestJson.mockResolvedValue(response);
      const [group] = await fetchEspnStandings(matchup(league));
      return group.rows.map(row => [row.rank, row.name]);
    };

    it('sorts a table that ESPN sent out of order by ESPN rank', async () => {
      const order = await namesIn(conference([
        team(3, 'Third', { rank: 3, points: 10 }),
        team(1, 'First', { rank: 1, points: 30 }),
        team(4, 'Fourth', { rank: 4, points: 5 }),
        team(2, 'Second', { rank: 2, points: 20 }),
      ]));

      expect(order).toEqual([[1, 'First'], [2, 'Second'], [3, 'Third'], [4, 'Fourth']]);
    });

    it('trusts the ESPN rank over the points when they disagree (ESPN applies its own tie-breakers)', async () => {
      const order = await namesIn(conference([
        team(1, 'Behind on points', { rank: 2, points: 30 }),
        team(2, 'Ahead on tie-breaker', { rank: 1, points: 30 }),
      ]));

      expect(order.map(([, name]) => name)).toEqual(['Ahead on tie-breaker', 'Behind on points']);
    });

    it('falls back to points, then wins, then goal difference when there is no rank', async () => {
      const order = await namesIn(conference([
        team(1, 'Low points', { points: 20, wins: 6, pointdifferential: 4 }),
        team(2, 'Most wins', { points: 30, wins: 9, pointdifferential: 1 }),
        team(3, 'Better goal difference', { points: 30, wins: 8, pointdifferential: 12 }),
        team(4, 'Fewer wins', { points: 30, wins: 8, pointdifferential: 2 }),
      ]));

      expect(order.map(([, name]) => name))
        .toEqual(['Most wins', 'Better goal difference', 'Fewer wins', 'Low points']);
      expect(order.map(([rank]) => rank)).toEqual([1, 2, 3, 4]);
    });

    it('ignores ranks that carry no information', async () => {
      const allZero = await namesIn(conference([
        team(1, 'A', { rank: 0, points: 10 }),
        team(2, 'B', { rank: 0, points: 30 }),
      ]));
      const allSame = await namesIn(conference([
        team(1, 'A', { rank: 1, points: 10 }),
        team(2, 'B', { rank: 1, points: 30 }),
      ]));

      expect(allZero.map(([, name]) => name)).toEqual(['B', 'A']);
      expect(allSame.map(([, name]) => name)).toEqual(['B', 'A']);
    });

    it('falls back to points when only some teams have a rank', async () => {
      const order = await namesIn(conference([
        team(1, 'Ranked low', { rank: 5, points: 10 }),
        team(2, 'No rank', { points: 40 }),
        team(3, 'Ranked high', { rank: 1, points: 25 }),
      ]));

      expect(order.map(([, name]) => name)).toEqual(['No rank', 'Ranked high', 'Ranked low']);
    });

    it('keeps the order ESPN sent for teams that are fully level', async () => {
      const order = await namesIn(conference([
        team(1, 'Sent first', { points: 20, wins: 5, pointdifferential: 3 }),
        team(2, 'Sent second', { points: 20, wins: 5, pointdifferential: 3 }),
        team(3, 'Sent third', { points: 20, wins: 5, pointdifferential: 3 }),
      ]));

      expect(order.map(([, name]) => name)).toEqual(['Sent first', 'Sent second', 'Sent third']);
    });

    it('puts teams without any numbers last and does not crash', async () => {
      const order = await namesIn(conference([
        team(1, 'No numbers'),
        team(2, 'Has points', { points: 3 }),
      ]));

      expect(order.map(([, name]) => name)).toEqual(['Has points', 'No numbers']);
    });

    it('moves the matchup flag along with the team', async () => {
      requestJson.mockResolvedValue(conference([
        team(1, 'Away team', { rank: 3 }),
        team(5, 'Leader', { rank: 1 }),
        team(2, 'Home team', { rank: 2 }),
      ]));

      const [group] = await fetchEspnStandings(matchup());

      expect(group.rows.map(row => [row.rank, row.name, row.isMatchupTeam])).toEqual([
        [1, 'Leader', false],
        [2, 'Home team', true],
        [3, 'Away team', true],
      ]);
    });

    it('sorts every group of a competition on its own', async () => {
      requestJson.mockResolvedValue({
        id: '1',
        name: 'FIFA World Cup',
        children: [
          { id: 'A', name: 'Group A', standings: { entries: [team(1, 'A2', { rank: 2 }), team(9, 'A1', { rank: 1 })] } },
          { id: 'B', name: 'Group B', standings: { entries: [team(2, 'B2', { points: 1 }), team(8, 'B1', { points: 6 })] } },
        ],
      });

      const groups = await fetchEspnStandings(matchup('FIFA_WORLD'));

      expect(groups.map(group => group.rows.map(row => row.name))).toEqual([['A1', 'A2'], ['B1', 'B2']]);
    });

    it('does not re-order win-loss tables of leagues that did not opt in, even with rank stats', async () => {
      requestJson.mockResolvedValue({
        id: '2',
        name: 'AFC East',
        standings: {
          entries: [
            team(1, 'Sent first', { rank: 9, wins: 1, losses: 9, winpercent: 0.1 }),
            team(2, 'Sent second', { rank: 1, wins: 9, losses: 1, winpercent: 0.9 }),
          ],
        },
      });

      const [group] = await fetchEspnStandings(matchup('NFL'));
      expect(group.rows.map(row => row.name)).toEqual(['Sent first', 'Sent second']);
    });

    it('does not re-order NHL tables, which rank by points rather than winning percentage', async () => {
      requestJson.mockResolvedValue({
        id: '2',
        name: 'Atlantic',
        standings: {
          entries: [
            // ESPN's order is by points; sorting by winning percentage would swap these two
            team(1, 'More points', { points: 45, winpercent: 0.5 }),
            team(2, 'Better percentage', { points: 40, winpercent: 0.6 }),
          ],
        },
      });

      const [group] = await fetchEspnStandings(matchup('NHL'));
      expect(group.rows.map(row => row.name)).toEqual(['More points', 'Better percentage']);
    });
  });

  describe('NBA table order', () => {
    let season = 2700;
    const matchup = () => ({
      league: 'NBA',
      seasonYear: (season += 1),
      awayTeam: { id: '1' },
      homeTeam: { id: '2' },
    });
    const team = (id, name, stats = {}) => ({
      team: { id: String(id), displayName: name },
      stats: Object.entries(stats).map(([type, value]) => ({ type, value })),
    });
    const division = entries => ({ id: '2', name: 'Central', standings: { entries } });
    const namesIn = async entries => {
      requestJson.mockResolvedValue(division(entries));
      const [group] = await fetchEspnStandings(matchup());
      return group.rows.map(row => [row.rank, row.name]);
    };

    it('sorts a division that ESPN sent out of order by winning percentage', async () => {
      const order = await namesIn([
        team(3, 'Third', { winpercent: 0.4, wins: 8, losses: 12 }),
        team(1, 'First', { winpercent: 0.75, wins: 15, losses: 5 }),
        team(4, 'Fourth', { winpercent: 0.1, wins: 2, losses: 18 }),
        team(2, 'Second', { winpercent: 0.6, wins: 12, losses: 8 }),
      ]);

      expect(order).toEqual([[1, 'First'], [2, 'Second'], [3, 'Third'], [4, 'Fourth']]);
    });

    it('breaks ties by games behind, then by wins, then by the order ESPN sent', async () => {
      const order = await namesIn([
        team(1, 'Sent first, level', { winpercent: 0.5, gamesbehind: 3, wins: 10 }),
        team(2, 'Fewer games behind', { winpercent: 0.5, gamesbehind: 2, wins: 8 }),
        team(3, 'More wins', { winpercent: 0.5, gamesbehind: 3, wins: 12 }),
        team(4, 'Sent last, level', { winpercent: 0.5, gamesbehind: 3, wins: 10 }),
      ]);

      expect(order.map(([, name]) => name)).toEqual([
        'Fewer games behind',
        'More wins',
        'Sent first, level',
        'Sent last, level',
      ]);
    });

    it('keeps the order ESPN sent when a team has no winning percentage', async () => {
      const order = await namesIn([
        team(1, 'Sent first', { winpercent: 0.2 }),
        team(2, 'Sent second', {}),
        team(3, 'Sent third', { winpercent: 0.9 }),
      ]);

      expect(order.map(([, name]) => name)).toEqual(['Sent first', 'Sent second', 'Sent third']);
    });

    it('sorts each division after the conference has been expanded', async () => {
      requestJson.mockImplementation(async url => {
        if (url.includes('group=5')) {
          return {
            id: '5',
            name: 'Eastern Conference',
            isConference: true,
            children: [
              { id: '2', name: 'Central', standings: { entries: [
                team(9, 'Central bottom', { winpercent: 0.2 }),
                team(1, 'Central top', { winpercent: 0.8 }),
              ] } },
              { id: '9', name: 'Southeast', standings: { entries: [
                team(8, 'Southeast bottom', { winpercent: 0.3 }),
                team(2, 'Southeast top', { winpercent: 0.7 }),
              ] } },
            ],
          };
        }
        return {
          id: '7',
          name: 'NBA',
          children: [{
            id: '5',
            name: 'Eastern Conference',
            isConference: true,
            standings: { entries: [team(1, 'Central top', { winpercent: 0.8 }), team(2, 'Southeast top', { winpercent: 0.7 })] },
          }],
        };
      });

      const groups = await fetchEspnStandings(matchup());

      expect(groups.map(group => [group.name, group.rows.map(row => row.name)])).toEqual([
        ['Central', ['Central top', 'Central bottom']],
        ['Southeast', ['Southeast top', 'Southeast bottom']],
      ]);
    });

    it('marks the matchup teams after sorting', async () => {
      requestJson.mockResolvedValue(division([
        team(1, 'Away team', { winpercent: 0.3 }),
        team(5, 'Leader', { winpercent: 0.9 }),
        team(2, 'Home team', { winpercent: 0.6 }),
      ]));

      const [group] = await fetchEspnStandings(matchup());

      expect(group.rows.map(row => [row.rank, row.name, row.isMatchupTeam])).toEqual([
        [1, 'Leader', false],
        [2, 'Home team', true],
        [3, 'Away team', true],
      ]);
    });
  });

  describe('college basketball table order', () => {
    let season = 2800;
    // Conference play has started by default, so the table is ordered by seed.
    const team = (id, name, stats = {}) => ({
      team: { id: String(id), displayName: name },
      stats: Object.entries({ vsconf_wins: 1, vsconf_losses: 0, ...stats }).map(([type, value]) => ({ type, value })),
    });
    const namesIn = async (entries, league = 'NCAAW') => {
      requestJson.mockResolvedValue({ id: '5', name: 'Big Sky Conference', standings: { entries } });
      const [group] = await fetchEspnStandings({
        league, seasonYear: (season += 1), awayTeam: { id: '1' }, homeTeam: { id: '2' },
      });
      return group.rows.map(row => row.name);
    };

    it.each(['NCAAW', 'NCAAM'])('orders a %s conference by ESPN seed, not by overall record', async (league) => {
      // Overall winpercent would rank "Idaho" first and "Eagles" level with "Bobcats"; the seed differs.
      const order = await namesIn([
        team(9, 'Tech', { playoffseed: 9, winpercent: 0.4 }),
        team(1, 'Eagles', { playoffseed: 6, winpercent: 0.64 }),
        team(7, 'Idaho', { playoffseed: 2, winpercent: 0.9 }),
        team(2, 'Bears', { playoffseed: 5, winpercent: 0.67 }),
        team(8, 'Montana', { playoffseed: 1, winpercent: 0.5 }),
      ], league);
      expect(order).toEqual(['Montana', 'Idaho', 'Bears', 'Eagles', 'Tech']);
    });

    it.each([
      ['a missing seed', [1, undefined, 3]],
      ['a zero seed', [1, 0, 3]],
      ['a duplicate seed', [2, 2, 3]],
      ['a fractional seed', [1, 1.5, 3]],
      ['a negative seed', [1, -2, 3]],
    ])('keeps the order ESPN sent with %s', async (_label, seeds) => {
      const order = await namesIn(seeds.map((seed, i) => team(i + 1, `Sent ${i + 1}`, seed === undefined ? {} : { playoffseed: seed })));
      expect(order).toEqual(['Sent 1', 'Sent 2', 'Sent 3']);
    });

    describe('conference record', () => {
      const withConf = (id, name, seed, overall, conf) => team(id, name, {
        playoffseed: seed,
        wins: overall[0], losses: overall[1], winpercent: overall[0] / (overall[0] + overall[1]), gamesbehind: 9,
        // No conference record at all: override the helper's default of one conference win.
        ...(conf ? {
          vsconf_wins: conf[0], vsconf_losses: conf[1], vsconf_winpercent: conf[2], vsconf_gamesbehind: conf[3],
        } : { vsconf_wins: undefined, vsconf_losses: undefined }),
      });
      const rowsOf = async entries => {
        requestJson.mockResolvedValue({ id: '2', name: 'ACC', standings: { entries } });
        const [group] = await fetchEspnStandings({
          league: 'NCAAW', seasonYear: (season += 1), awayTeam: { id: '1' }, homeTeam: { id: '2' },
        });
        return group.rows.map(row => [row.name, row.wins, row.losses, row.winPercentage, row.gamesBehind]);
      };

      it('shows the conference record, percentage and games behind instead of the overall ones', async () => {
        expect(await rowsOf([
          withConf(2, 'Cal', 2, [12, 0], [1, 0, 1, 0.5]),
          withConf(1, 'UNC', 1, [11, 3], [2, 0, 1, 0]),
        ])).toEqual([
          ['UNC', 2, 0, 1, 0],
          ['Cal', 1, 0, 1, 0.5],
        ]);
      });

      it('falls back to overall records, ordered by them, when one team has no conference record', async () => {
        expect(await rowsOf([
          withConf(1, 'UNC', 1, [11, 3], [2, 0, 1, 0]),
          withConf(2, 'Cal', 2, [12, 0], null),
        ])).toEqual([
          ['Cal', 12, 0, 1, 9],
          ['UNC', 11, 3, 11 / 14, 9],
        ]);
      });

      it('shows overall records, ordered by overall percentage, before any conference game is played', async () => {
        // ESPN reports 0-0 for everyone and a seed that disagrees with the overall record.
        expect(await rowsOf([
          withConf(1, 'Seed one', 1, [8, 4], [0, 0, 0, 0]),
          withConf(2, 'Seed two', 2, [11, 1], [0, 0, 0, 0]),
          withConf(3, 'Seed three', 3, [9, 3], [0, 0, 0, 0]),
        ])).toEqual([
          ['Seed two', 11, 1, 11 / 12, 9],
          ['Seed three', 9, 3, 9 / 12, 9],
          ['Seed one', 8, 4, 8 / 12, 9],
        ]);
      });

      it('keeps a 0-0 team in a table once some teams have played conference games', async () => {
        expect(await rowsOf([
          withConf(1, 'Played', 1, [8, 4], [1, 0, 1, 0]),
          withConf(2, 'Not yet', 2, [11, 1], [0, 0, 0, 0.5]),
        ])).toEqual([
          ['Played', 1, 0, 1, 0],
          ['Not yet', 0, 0, 0, 0.5],
        ]);
      });

      it('does not use a non-numeric conference record', async () => {
        const entries = [withConf(1, 'UNC', 1, [11, 3], [2, 0, 1, 0]), withConf(2, 'Cal', 2, [12, 0], [1, 0, 1, 0.5])];
        entries[0].stats.find(stat => stat.type === 'vsconf_wins').value = '<script>alert(1)</script>';
        expect((await rowsOf(entries))[0].slice(0, 3)).toEqual(['Cal', 12, 0]);
      });
    });

    it('ignores a non-numeric seed', async () => {
      const entries = [team(1, 'Sent 1', { playoffseed: 3 }), team(2, 'Sent 2', { playoffseed: 1 })];
      entries[1].stats[0].value = '<img src=x onerror=alert(1)>';
      expect(await namesIn(entries)).toEqual(['Sent 1', 'Sent 2']);
    });
  });

  describe('NHL standings', () => {
    let season = 2800;
    const matchup = (awayId = '1', homeId = '2') => ({
      league: 'NHL',
      seasonYear: (season += 1),
      awayTeam: { id: awayId },
      homeTeam: { id: homeId },
    });
    const team = (id, name, stats = {}) => ({
      team: { id: String(id), displayName: name },
      stats: Object.entries(stats).map(([type, value]) => ({ type, value })),
    });
    const withNamedStat = (id, name, stat) => ({ team: { id: String(id), displayName: name }, stats: [stat] });
    const divisionTable = entries => ({ id: '2', name: 'Atlantic Division', standings: { entries } });
    const rowsOf = async entries => {
      requestJson.mockResolvedValue(divisionTable(entries));
      const [group] = await fetchEspnStandings(matchup());
      return group.rows;
    };

    describe('conference and division tables', () => {
      const conferenceFlow = ({ east, west, atlantic, metro, pacific }) => {
        requestJson.mockImplementation(async url => {
          if (url.includes('group=7')) {
            return {
              id: '7',
              name: 'Eastern Conference',
              children: [
                { id: '32', name: 'Atlantic Division', standings: { entries: atlantic } },
                { id: '33', name: 'Metropolitan Division', standings: { entries: metro } },
              ],
            };
          }
          if (url.includes('group=8')) {
            return {
              id: '8',
              name: 'Western Conference',
              children: [{ id: '40', name: 'Pacific Division', standings: { entries: pacific } }],
            };
          }
          return {
            id: '9',
            name: 'NHL',
            children: [
              { id: '7', name: 'Eastern Conference', isConference: true, standings: { entries: east } },
              { id: '8', name: 'Western Conference', isConference: true, standings: { entries: west } },
            ],
          };
        });
      };

      it('shows each matching conference after its divisions, with the hockey table format', async () => {
        const atlantic = [team(1, 'Buffalo', { points: 30 }), team(5, 'Boston', { points: 28 })];
        const metro = [team(6, 'Carolina', { points: 31 }), team(7, 'Devils', { points: 20 })];
        conferenceFlow({
          east: [...atlantic, ...metro],
          west: [team(2, 'Vegas', { points: 33 }), team(9, 'Utah', { points: 25 })],
          atlantic,
          metro,
          pacific: [team(2, 'Vegas', { points: 33 }), team(9, 'Utah', { points: 25 })],
        });

        const groups = await fetchEspnStandings(matchup('1', '2'));

        // Buffalo (Atlantic, East) at Vegas (Pacific, West)
        expect(groups.map(group => group.name)).toEqual([
          'Atlantic Division',
          'Eastern Conference',
          'Pacific Division',
          'Western Conference',
        ]);
        expect(groups.every(group => group.tableFormat === 'hockey')).toBe(true);
        expect(groups.every(group => group.rows.some(row => row.isMatchupTeam))).toBe(true);
      });

      it('shows one conference and its division when both teams are from the same division', async () => {
        const atlantic = [team(1, 'Buffalo', { points: 30 }), team(2, 'Boston', { points: 28 })];
        const metro = [team(6, 'Carolina', { points: 31 })];
        conferenceFlow({
          east: [...atlantic, ...metro],
          west: [team(9, 'Utah', { points: 25 })],
          atlantic,
          metro,
          pacific: [team(9, 'Utah', { points: 25 })],
        });

        const groups = await fetchEspnStandings(matchup('1', '2'));

        expect(groups.map(group => group.name)).toEqual(['Atlantic Division', 'Eastern Conference']);
      });

      it('lists every team of the conference, sorted by points', async () => {
        const atlantic = [team(1, 'Buffalo', { points: 30 }), team(5, 'Boston', { points: 28 })];
        const metro = [team(6, 'Carolina', { points: 31 }), team(2, 'Rangers', { points: 20 })];
        conferenceFlow({
          // ESPN sends the conference in division order, not table order
          east: [...atlantic, ...metro],
          west: [team(9, 'Utah', { points: 25 })],
          atlantic,
          metro,
          pacific: [],
        });

        const groups = await fetchEspnStandings(matchup('1', '2'));
        const conference = groups.find(group => group.name === 'Eastern Conference');

        expect(conference.rows.map(row => [row.rank, row.name])).toEqual([
          [1, 'Carolina'],
          [2, 'Buffalo'],
          [3, 'Boston'],
          [4, 'Rangers'],
        ]);
        expect(conference.rows.filter(row => row.isMatchupTeam).map(row => row.name)).toEqual(['Buffalo', 'Rangers']);
      });

      it('falls back to the conference table when ESPN has no division data', async () => {
        requestJson.mockImplementation(async url => (url.includes('group=7')
          ? { id: '7', name: 'Eastern Conference', standings: { entries: [] } }
          : {
            id: '9',
            name: 'NHL',
            children: [{
              id: '7',
              name: 'Eastern Conference',
              isConference: true,
              standings: { entries: [team(1, 'Buffalo', { points: 30 }), team(2, 'Boston', { points: 28 })] },
            }],
          }));

        const groups = await fetchEspnStandings(matchup('1', '2'));

        expect(groups.map(group => [group.name, group.tableFormat])).toEqual([['Eastern Conference', 'hockey']]);
      });

      it('does not add conference tables for other leagues', async () => {
        requestJson.mockImplementation(async url => (url.includes('group=7')
          ? {
            id: '7',
            name: 'Eastern Conference',
            children: [{ id: '2', name: 'Central', standings: { entries: [team(1, 'A', { winpercent: 0.6 }), team(2, 'B', { winpercent: 0.5 })] } }],
          }
          : {
            id: '9',
            name: 'NBA',
            children: [{
              id: '7',
              name: 'Eastern Conference',
              isConference: true,
              standings: { entries: [team(1, 'A', { winpercent: 0.6 }), team(2, 'B', { winpercent: 0.5 })] },
            }],
          }));

        const groups = await fetchEspnStandings({ ...matchup('1', '2'), league: 'NBA' });
        expect(groups.map(group => group.name)).toEqual(['Central']);
      });
    });

    describe('overtime losses', () => {
      it.each([
        ['type otlosses', { type: 'otlosses', value: 4 }],
        ['type overtimelosses', { type: 'overtimelosses', value: 4 }],
        ['an uppercase type', { type: 'OTLosses', value: 4 }],
        ['name overtimeLosses', { type: 'something', name: 'overtimeLosses', value: 4 }],
        ['abbreviation OTL', { type: 'something', abbreviation: 'OTL', value: 4 }],
      ])('reads the overtime losses from %s', async (_label, stat) => {
        const rows = await rowsOf([withNamedStat(1, 'Buffalo', stat), team(2, 'Boston')]);
        expect(rows[0].overtimeLosses).toBe(4);
        expect(rows[1].overtimeLosses).toBeNull();
      });

      it('keeps a zero', async () => {
        const rows = await rowsOf([team(1, 'Buffalo', { otlosses: 0 }), team(2, 'Boston')]);
        expect(rows[0].overtimeLosses).toBe(0);
      });

      it.each([
        ['junk', { type: 'otlosses', value: 'n/a' }],
        ['a missing value', { type: 'otlosses' }],
      ])('is null for %s', async (_label, stat) => {
        const rows = await rowsOf([withNamedStat(1, 'Buffalo', stat), team(2, 'Boston')]);
        expect(rows[0].overtimeLosses).toBeNull();
      });

      it('keeps regulation losses as sent when they do not include the overtime losses', async () => {
        // 20 + 7 + 5 = 32 games, so losses (7) already exclude the 5 overtime losses
        const rows = await rowsOf([
          team(1, 'Buffalo', { wins: 20, losses: 7, otlosses: 5, gamesplayed: 32, points: 45 }),
          team(2, 'Boston'),
        ]);

        expect(rows[0]).toMatchObject({ wins: 20, losses: 7, overtimeLosses: 5, gamesPlayed: 32, points: 45 });
      });

      it('separates overtime losses that ESPN already counted in the losses', async () => {
        // 20 + 12 = 32 games, so the 12 losses contain the 5 overtime losses
        const rows = await rowsOf([
          team(1, 'Buffalo', { wins: 20, losses: 12, otlosses: 5, gamesplayed: 32, points: 45 }),
          team(2, 'Boston'),
        ]);

        expect(rows[0]).toMatchObject({ wins: 20, losses: 7, overtimeLosses: 5 });
      });

      it.each([
        ['there are no overtime losses', { wins: 20, losses: 12, otlosses: 0, gamesplayed: 32 }],
        ['the games played are unknown', { wins: 20, losses: 12, otlosses: 5 }],
        ['the stat is missing', { wins: 20, losses: 12, gamesplayed: 32 }],
      ])('leaves the losses alone when %s', async (_label, stats) => {
        const rows = await rowsOf([team(1, 'Buffalo', stats), team(2, 'Boston')]);
        expect(rows[0].losses).toBe(12);
      });
    });

    describe('order', () => {
      it('sorts a table that ESPN sent out of order by points', async () => {
        const rows = await rowsOf([
          team(3, 'Third', { points: 20 }),
          team(1, 'First', { points: 40 }),
          team(2, 'Second', { points: 30 }),
        ]);

        expect(rows.map(row => [row.rank, row.name])).toEqual([[1, 'First'], [2, 'Second'], [3, 'Third']]);
      });

      it('puts the team with fewer games played first when points are level', async () => {
        const rows = await rowsOf([
          team(1, 'More games', { points: 30, gamesplayed: 28, wins: 14 }),
          team(2, 'Fewer games', { points: 30, gamesplayed: 26, wins: 12 }),
        ]);

        expect(rows.map(row => row.name)).toEqual(['Fewer games', 'More games']);
      });

      it('then prefers more wins, then the better goal difference', async () => {
        const rows = await rowsOf([
          team(1, 'Fewer wins', { points: 30, gamesplayed: 26, wins: 12, pointdifferential: 10 }),
          team(2, 'More wins', { points: 30, gamesplayed: 26, wins: 14, pointdifferential: 1 }),
          team(3, 'Better difference', { points: 30, gamesplayed: 26, wins: 12, pointdifferential: 15 }),
        ]);

        expect(rows.map(row => row.name)).toEqual(['More wins', 'Better difference', 'Fewer wins']);
      });

      it('uses the ESPN rank when it is available', async () => {
        const rows = await rowsOf([
          team(1, 'Rank two', { rank: 2, points: 50 }),
          team(2, 'Rank one', { rank: 1, points: 40 }),
        ]);

        expect(rows.map(row => row.name)).toEqual(['Rank one', 'Rank two']);
      });
    });

    it('reads games played and points for the hockey table', async () => {
      const rows = await rowsOf([
        team(1, 'Buffalo', { gamesplayed: 32, points: 45, wins: 20, losses: 7, otlosses: 5 }),
        team(2, 'Boston'),
      ]);

      expect(rows[0]).toMatchObject({ gamesPlayed: 32, points: 45, wins: 20, losses: 7, overtimeLosses: 5 });
    });
  });

  describe('competitions with groups', () => {
    let season = 2600;
    const matchup = league => ({
      league,
      seasonYear: (season += 1),
      awayTeam: { id: '10' },
      homeTeam: { id: '20' },
    });
    const entry = (id, name, points) => ({
      team: { id: String(id), displayName: name },
      stats: [{ type: 'points', value: points }],
    });

    it('reads the World Cup group tables from the FIFA World Cup endpoint', async () => {
      requestJson.mockResolvedValue({
        id: '4',
        name: 'FIFA World Cup',
        children: [
          { id: '1', name: 'Group A', standings: { entries: [entry(10, 'Mexico', 6), entry(11, 'Poland', 3)] } },
          { id: '2', name: 'Group B', standings: { entries: [entry(20, 'Canada', 4), entry(21, 'Italy', 1)] } },
          { id: '3', name: 'Group C', standings: { entries: [entry(30, 'Brazil', 9), entry(31, 'Serbia', 0)] } },
        ],
      });

      const groups = await fetchEspnStandings(matchup('FIFA_WORLD'));

      expect(requestJson).toHaveBeenCalledWith(
        expect.stringMatching(/\/soccer\/fifa\.world\/standings\?season=\d+$/),
        expect.any(Object),
      );
      // only the groups that contain one of the two teams
      expect(groups.map(group => [group.name, group.tableFormat])).toEqual([
        ['Group A', 'points'],
        ['Group B', 'points'],
      ]);
      expect(groups[0].rows.map(row => row.isMatchupTeam)).toEqual([true, false]);
      expect(groups[1].rows.map(row => row.isMatchupTeam)).toEqual([true, false]);
    });

    it('shows a single group when both teams play in it', async () => {
      requestJson.mockResolvedValue({
        id: '4',
        name: 'FIFA World Cup',
        children: [
          { id: '1', name: 'Group A', standings: { entries: [entry(10, 'Mexico', 6), entry(20, 'Canada', 3)] } },
          { id: '2', name: 'Group B', standings: { entries: [entry(30, 'Brazil', 9), entry(31, 'Serbia', 0)] } },
        ],
      });

      const groups = await fetchEspnStandings(matchup('FIFA_WORLD'));
      expect(groups.map(group => group.name)).toEqual(['Group A']);
    });

    it('reads the Champions League table from the UEFA Champions League endpoint', async () => {
      requestJson.mockResolvedValue({
        id: '2',
        name: 'UEFA Champions League',
        children: [{
          id: '1',
          name: 'League Phase',
          standings: { entries: [entry(20, 'Arsenal', 7), entry(10, 'Bayern', 9)] },
        }],
      });

      const [group] = await fetchEspnStandings(matchup('UCL'));

      expect(requestJson).toHaveBeenCalledWith(
        expect.stringMatching(/\/soccer\/uefa\.champions\/standings\?season=\d+$/),
        expect.any(Object),
      );
      expect(group.tableFormat).toBe('points');
      expect(group.rows.map(row => [row.rank, row.name])).toEqual([[1, 'Bayern'], [2, 'Arsenal']]);
    });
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
      // the conference table follows its divisions
      groupNames: ['Atlantic Division', 'Metropolitan Division', 'Eastern Conference'],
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

describe("fetchEspnStandings with an unusable game or league", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const teams = { awayTeam: { id: "1" }, homeTeam: { id: "2" } };

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "nba"],
    ["a number", 7],
    ["an empty object", {}],
  ])("rejects %s as the game without asking ESPN", async (_label, game) => {
    await expect(fetchEspnStandings(game)).rejects.toThrow(/not available/);
    expect(requestJson).not.toHaveBeenCalled();
  });

  it.each([
    "__proto__", "constructor", "toString", "hasOwnProperty", "valueOf", "prototype",
    "<img src=x onerror=alert(1)>", "nba/../../x", "", " ",
  ])("treats the league key %j as unsupported and asks ESPN nothing", async (league) => {
    await expect(fetchEspnStandings({ league, seasonYear: 2027, ...teams })).rejects.toThrow(/not available/);
    expect(requestJson).not.toHaveBeenCalled();
  });

  it.each([[null], [undefined], ["x"], [2027.5], [1800], [{}]])(
    "rejects the season year %j before any request", async (seasonYear) => {
      await expect(fetchEspnStandings({ league: "NBA", seasonYear, ...teams })).rejects.toThrow(/season year/);
      expect(requestJson).not.toHaveBeenCalled();
    },
  );
});

describe("fetchEspnStandings for the national team competitions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["FIFA_WWC", "fifa.wwc", 2027],
    ["UEFA_NATIONS", "uefa.nations", 2026],
    ["WCQ_UEFA", "fifa.worldq.uefa", 2025],
    ["UEFA_EURO", "uefa.euro", 2024],
  ])("reads the group tables of %s as a points table for the game's season", async (league, slug, seasonYear) => {
    const entry = (id, name, points) => ({
      team: { id, displayName: name },
      stats: [{ type: "points", value: points }, { type: "wins", value: 1 }, { type: "losses", value: 0 }, { type: "ties", value: 0 }],
    });
    requestJson.mockResolvedValue({
      id: "0",
      name: "Qualifying",
      children: [
        { id: "A", name: "Group A", standings: { entries: [entry("2", "Home", 3), entry("1", "Away", 6), entry("9", "Other", 1)] } },
        { id: "B", name: "Group B", standings: { entries: [entry("7", "Elsewhere", 4), entry("8", "Nowhere", 2)] } },
      ],
    });

    const groups = await fetchEspnStandings({ league, seasonYear, awayTeam: { id: "1" }, homeTeam: { id: "2" } });

    expect(requestJson).toHaveBeenCalledWith(
      `https://site.api.espn.com/apis/v2/sports/soccer/${slug}/standings?season=${seasonYear}`,
      expect.any(Object),
    );
    expect(groups).toHaveLength(1); // only the group of the two teams
    expect(groups[0]).toMatchObject({ name: "Group A", tableFormat: "points" });
    expect(groups[0].rows.map(row => [row.rank, row.name, row.points, row.isMatchupTeam])).toEqual([
      [1, "Away", 6, true], [2, "Home", 3, true], [3, "Other", 1, false],
    ]);
  });
});
