import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from './apiRequest';
import { canShowRankings, fetchEspnRankings, hasRankedTeam } from './espnRankings';

vi.mock('./apiRequest', () => ({ requestJson: vi.fn() }));
// Skip the one-minute response cache so every test gets its own mocked response.
vi.mock('./cachedJson', async () => {
  const { requestJson: request } = await import('./apiRequest');
  return { requestCachedJson: (url, options) => request(url, options) };
});

const rank = (id, name, current, extra = {}) => ({
  current,
  previous: current,
  points: 1500 - current * 10,
  recordSummary: '8-1',
  team: {
    id: String(id),
    location: name,
    name: 'Mascots',
    abbreviation: name.slice(0, 3).toUpperCase(),
    logo: `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`,
  },
  ...extra,
});

const poll = (name, ranks, extra = {}) => ({ id: name, name, shortName: name, ranks, ...extra });

const baseGame = {
  league: 'FBS',
  awayTeam: { id: '1', ranking: 3 },
  homeTeam: { id: '2', ranking: null },
};

describe('hasRankedTeam', () => {
  it.each([
    [{ awayTeam: { ranking: 1 }, homeTeam: {} }, true],
    [{ awayTeam: {}, homeTeam: { ranking: 25 } }, true],
    [{ awayTeam: { ranking: 3 }, homeTeam: { ranking: 9 } }, true],
    [{ awayTeam: { ranking: '7' }, homeTeam: {} }, true],
    [{ awayTeam: { ranking: 26 }, homeTeam: {} }, false],
    [{ awayTeam: { ranking: 0 }, homeTeam: {} }, false],
    [{ awayTeam: { ranking: null }, homeTeam: { ranking: '' } }, false],
    [{ awayTeam: { ranking: 2.5 }, homeTeam: {} }, false],
    [{ awayTeam: { ranking: 'abc' }, homeTeam: {} }, false],
    [{}, false],
    [undefined, false],
  ])('%o -> %s', (game, expected) => {
    expect(hasRankedTeam(game)).toBe(expected);
  });
});

describe('canShowRankings', () => {
  it.each(['FBS', 'FCS', 'NCAAM', 'NCAAW', 'fbs'])('is true for a ranked %s game', league => {
    expect(canShowRankings({ ...baseGame, league })).toBe(true);
  });

  it.each(['NFL', 'NBA', 'NHL', 'BUNDESLIGA1', 'MLS', 'UNKNOWN', undefined])(
    'is false for %s, which has no rankings endpoint',
    league => {
      expect(canShowRankings({ ...baseGame, league })).toBe(false);
    },
  );

  it('is false when neither team is ranked', () => {
    expect(canShowRankings({ ...baseGame, awayTeam: { id: '1' }, homeTeam: { id: '2' } })).toBe(false);
  });
});

describe('fetchEspnRankings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not call ESPN for games without a ranked team', async () => {
    const result = await fetchEspnRankings({ ...baseGame, awayTeam: { id: '1' } });

    expect(result).toEqual([]);
    expect(requestJson).not.toHaveBeenCalled();
  });

  it('does not call ESPN for leagues without rankings', async () => {
    const result = await fetchEspnRankings({ ...baseGame, league: 'NFL' });

    expect(result).toEqual([]);
    expect(requestJson).not.toHaveBeenCalled();
  });

  it('maps the ranks of every poll that contains a matchup team', async () => {
    requestJson.mockResolvedValue({
      rankings: [
        poll('AP Top 25', [rank(5, 'Texas', 2), rank(1, 'Georgia', 1), rank(2, 'Ohio State', 3)], {
          id: '1',
          shortName: 'AP Poll',
        }),
        poll('Coaches Poll', [rank(1, 'Georgia', 2), rank(2, 'Ohio State', 1)], { id: '2' }),
      ],
    });

    const polls = await fetchEspnRankings({ ...baseGame, league: 'FBS' });

    expect(requestJson).toHaveBeenCalledWith(
      expect.stringContaining('/football/college-football/rankings'),
      expect.any(Object),
    );
    expect(polls.map(item => [item.id, item.name, item.shortName])).toEqual([
      ['1', 'AP Top 25', 'AP Poll'],
      ['2', 'Coaches Poll', 'Coaches Poll'],
    ]);
    // rows are sorted by rank, whatever order ESPN sends
    expect(polls[0].rows.map(row => [row.rank, row.name])).toEqual([
      [1, 'Georgia Mascots'],
      [2, 'Texas Mascots'],
      [3, 'Ohio State Mascots'],
    ]);
    expect(polls[0].rows[0]).toEqual({
      id: '1',
      name: 'Georgia Mascots',
      abbreviation: 'GEO',
      logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/1.png',
      rank: 1,
      previousRank: 1,
      points: 1490,
      record: '8-1',
      isMatchupTeam: true,
    });
  });

  it('marks both matchup teams when both are ranked', async () => {
    requestJson.mockResolvedValue({
      rankings: [poll('AP Top 25', [rank(1, 'Georgia', 1), rank(2, 'Ohio State', 2), rank(3, 'Texas', 3)])],
    });

    const [result] = await fetchEspnRankings({
      ...baseGame,
      league: 'NCAAM',
      awayTeam: { id: '1', ranking: 1 },
      homeTeam: { id: '2', ranking: 2 },
    });

    expect(result.rows.map(row => row.isMatchupTeam)).toEqual([true, true, false]);
  });

  it('drops polls that do not rank either team', async () => {
    requestJson.mockResolvedValue({
      rankings: [
        poll('AP Top 25', [rank(1, 'Georgia', 1)]),
        poll('Coaches Poll', [rank(8, 'Somebody Else', 1)]),
      ],
    });

    const polls = await fetchEspnRankings({ ...baseGame, league: 'NCAAW' });
    expect(polls.map(item => item.name)).toEqual(['AP Top 25']);
  });

  it('returns nothing when no poll contains a matchup team', async () => {
    requestJson.mockResolvedValue({ rankings: [poll('AP Top 25', [rank(8, 'Somebody Else', 1)])] });

    expect(await fetchEspnRankings({ ...baseGame, league: 'FCS' })).toEqual([]);
  });

  it.each([
    ['no rankings list', {}],
    ['a rankings value that is not a list', { rankings: 'nope' }],
    ['null', null],
  ])('returns nothing for a response with %s', async (_label, response) => {
    requestJson.mockResolvedValue(response);

    expect(await fetchEspnRankings({ ...baseGame, league: 'NCAAM', awayTeam: { id: '1', ranking: 4 } })).toEqual([]);
  });

  describe('team rows', () => {
    const fetchRow = async (entry, league) => {
      requestJson.mockResolvedValue({ rankings: [poll('AP Top 25', [entry])] });
      const [result] = await fetchEspnRankings({
        league,
        awayTeam: { id: '1', ranking: 1 },
        homeTeam: { id: '2' },
      });
      return result.rows[0];
    };

    it('skips entries without a usable rank or team', async () => {
      requestJson.mockResolvedValue({
        rankings: [poll('AP Top 25', [
          rank(1, 'Georgia', 1),
          rank(2, 'No Rank', 0),
          rank(3, 'Text Rank', 'abc'),
          { current: 4, team: { location: 'No Id' } },
          { current: 5 },
          { current: 6, team: { id: '9' } },
          null,
        ])],
      });

      const [result] = await fetchEspnRankings({ ...baseGame, league: 'NCAAW' });
      expect(result.rows.map(row => row.id)).toEqual(['1']);
    });

    it('treats a previous rank of 0 as not ranked last week', async () => {
      const row = await fetchRow(rank(1, 'Georgia', 4, { previous: 0 }), 'NCAAM');
      expect(row.previousRank).toBeNull();
    });

    it('reads a numeric string rank and previous rank', async () => {
      const row = await fetchRow(rank(1, 'Georgia', '4', { previous: '6' }), 'NCAAM');
      expect(row).toMatchObject({ rank: 4, previousRank: 6 });
    });

    it.each([
      ['a points string', '1480', 1480],
      ['a missing value', undefined, null],
      ['an empty string', '', null],
      ['junk', 'many', null],
    ])('handles %s for the poll points', async (_label, points, expected) => {
      const row = await fetchRow(rank(1, 'Georgia', 4, { points }), 'FCS');
      expect(row.points).toBe(expected);
    });

    it('trims the record and ignores blank or missing ones', async () => {
      expect((await fetchRow(rank(1, 'Georgia', 4, { recordSummary: ' 9-0 ' }), 'FBS')).record).toBe('9-0');
      expect((await fetchRow(rank(1, 'Georgia', 4, { recordSummary: '  ' }), 'FBS')).record).toBeNull();
      expect((await fetchRow(rank(1, 'Georgia', 4, { recordSummary: undefined }), 'FBS')).record).toBeNull();
    });

    it('builds the team name from the best available field', async () => {
      const named = fields => ({ current: 1, team: { id: '1', ...fields } });

      expect((await fetchRow(named({ displayName: 'Georgia Bulldogs', location: 'X', name: 'Y' }), 'NCAAM')).name)
        .toBe('Georgia Bulldogs');
      expect((await fetchRow(named({ location: 'Georgia', name: 'Bulldogs' }), 'NCAAM')).name)
        .toBe('Georgia Bulldogs');
      expect((await fetchRow(named({ nickname: 'Georgia' }), 'NCAAM')).name).toBe('Georgia');
      expect((await fetchRow(named({ shortDisplayName: 'UGA' }), 'NCAAM')).name).toBe('UGA');
    });

    it('uses the first https logo, falling back to the single logo field', async () => {
      const withLogos = logos => ({ current: 1, team: { id: '1', displayName: 'Georgia', logos } });

      expect((await fetchRow(withLogos([{ href: 'https://a.espncdn.com/one.png' }, { href: 'https://a.espncdn.com/two.png' }]), 'NCAAW')).logo)
        .toBe('https://a.espncdn.com/one.png');
      expect((await fetchRow({ current: 1, team: { id: '1', displayName: 'G', logo: 'https://a.espncdn.com/single.png' } }, 'NCAAW')).logo)
        .toBe('https://a.espncdn.com/single.png');
    });

    it.each([
      ['an http logo', 'http://a.espncdn.com/insecure.png'],
      // eslint-disable-next-line no-script-url
      ['a javascript: logo', 'javascript:alert(1)'],
      ['no logo', undefined],
    ])('drops %s', async (_label, logo) => {
      const row = await fetchRow({ current: 1, team: { id: '1', displayName: 'Georgia', logo } }, 'FCS');
      expect(row.logo).toBe('');
    });
  });

  it('gives polls without an id a stable fallback and a default name', async () => {
    requestJson.mockResolvedValue({
      rankings: [
        { type: 'ap', ranks: [rank(1, 'Georgia', 1)] },
        { ranks: [rank(1, 'Georgia', 2)] },
      ],
    });

    const polls = await fetchEspnRankings({ ...baseGame, league: 'NCAAM', homeTeam: { id: '2', ranking: 12 } });

    expect(polls.map(item => [item.id, item.name])).toEqual([['ap', 'Rankings'], ['1', 'Rankings']]);
  });

  it('passes the abort signal on and rejects when the request fails', async () => {
    const controller = new AbortController();
    requestJson.mockRejectedValue(new Error('ESPN is down'));

    await expect(
      fetchEspnRankings({ ...baseGame, league: 'FBS', awayTeam: { id: '77', ranking: 5 } }, { signal: controller.signal }),
    ).rejects.toThrow('ESPN is down');
    expect(requestJson).toHaveBeenCalledWith(expect.any(String), { signal: controller.signal });
  });
});
