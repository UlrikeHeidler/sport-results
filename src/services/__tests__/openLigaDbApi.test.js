import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearOpenLigaDbCache,
  fetchOpenLigaDbGames,
  getOpenLigaDbDateKey,
  getOpenLigaDbSeasonYear,
  isOpenLigaDbEnabled,
  normalizeOpenLigaMatch,
  setOpenLigaDbEnabled,
} from '../openLigaDbApi';
import { fetchGames } from '../sportsApi';

const makeMatch = (overrides = {}) => ({
  matchID: 42,
  matchDateTimeUTC: '2026-08-07T17:00:00Z',
  matchIsFinished: true,
  team1: { teamId: 1, teamName: 'Home FC', shortName: 'Home', teamIconUrl: '' },
  team2: { teamId: 2, teamName: 'Away FC', shortName: 'Away', teamIconUrl: '' },
  matchResults: [
    { resultTypeKind: 'HalfTime', resultOrderID: 1, pointsTeam1: 1, pointsTeam2: 0 },
    { resultTypeKind: 'After90Minutes', resultOrderID: 2, pointsTeam1: 2, pointsTeam2: 1 },
  ],
  goals: [],
  ...overrides,
});

describe('OpenLigaDB 3. Liga integration', () => {
  beforeEach(() => {
    setOpenLigaDbEnabled(true);
  });

  afterEach(() => {
    clearOpenLigaDbCache();
    setOpenLigaDbEnabled(false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('normalizes completed match results into the shared game shape', () => {
    const game = normalizeOpenLigaMatch(makeMatch(), 'bl3');

    expect(game).toMatchObject({
      id: '42',
      league: 'BL3',
      status: { type: 'STATUS_FINAL', completed: true },
      homeTeam: { name: 'Home FC', score: '2', winner: true },
      awayTeam: { name: 'Away FC', score: '1', winner: false },
    });
    expect(game.date).toBeInstanceOf(Date);
    expect(game.finishedAt).toBeInstanceOf(Date);
  });

  it('uses zero scores and scheduled status when no result is available', () => {
    const match = makeMatch({
      matchDateTimeUTC: '2026-08-08T17:00:00Z',
      matchIsFinished: false,
      matchResults: [],
    });
    const game = normalizeOpenLigaMatch(match, 'bl3', new Date('2026-08-07T12:00:00Z'));

    expect(game.status.type).toBe('STATUS_SCHEDULED');
    expect(game.homeTeam.score).toBe('0');
    expect(game.awayTeam.score).toBe('0');
  });

  it('uses the latest live goal score and marks the match in progress', () => {
    const match = makeMatch({
      matchIsFinished: false,
      matchResults: [],
      goals: [{ scoreTeam1: 1, scoreTeam2: 0 }],
    });
    const game = normalizeOpenLigaMatch(match, 'bl3', new Date('2026-08-07T17:45:00Z'));

    expect(game.status.type).toBe('STATUS_IN_PROGRESS');
    expect(game.homeTeam.score).toBe('1');
    expect(game.awayTeam.score).toBe('0');
  });

  describe('hostile result data', () => {
    const scoreOf = overrides => {
      const game = normalizeOpenLigaMatch(makeMatch(overrides), 'bl3');
      return [game.homeTeam.score, game.awayTeam.score];
    };

    it.each([
      ['null', null],
      ['a number', 7],
      ['a string', 'x'],
    ])('skips a result entry that is %s and still uses the real ones', (_label, bad) => {
      expect(scoreOf({
        matchResults: [bad, { resultTypeKind: 'After90Minutes', resultOrderID: 2, pointsTeam1: 3, pointsTeam2: 2 }, bad],
      })).toEqual(['3', '2']);
    });

    it('shows 0:0 when every result entry is unusable', () => {
      expect(scoreOf({ matchResults: [null, undefined, 5] })).toEqual(['0', '0']);
    });

    it('shows 0:0 when matchResults is not a list', () => {
      for (const matchResults of [null, 'x', 42, { a: 1 }]) {
        expect(scoreOf({ matchResults })).toEqual(['0', '0']);
      }
    });

    it.each([null, undefined, 'x', 3, {}])('ignores the unusable last goal %j for a live match', (lastGoal) => {
      expect(scoreOf({
        matchIsFinished: false,
        matchDateTimeUTC: new Date().toISOString(),
        matchResults: [{ resultTypeKind: 'Live', resultOrderID: 1, pointsTeam1: 1, pointsTeam2: 1 }],
        goals: [lastGoal],
      })).toEqual(['1', '1']);
    });

    it('skips unusable goal entries when listing the goals of a BL3 match', () => {
      const game = normalizeOpenLigaMatch(makeMatch({
        goals: [
          null,
          'x',
          7,
          { scoringTeamId: 1, goalGetterName: 'Real Scorer', matchMinute: 10, scoreTeam1: 1, scoreTeam2: 0 },
          undefined,
        ],
      }), 'bl3');
      expect(game.goals).toEqual([
        { minute: "10'", type: { text: 'Goal' }, team: '1', description: 'Real Scorer' },
      ]);
    });

    it.each([
      [{ pointsTeam1: '2', pointsTeam2: 'x' }],
      [{ pointsTeam1: NaN, pointsTeam2: Infinity }],
      [{ pointsTeam1: null, pointsTeam2: {} }],
    ])('does not show non-numeric scores %j', (fields) => {
      expect(scoreOf({
        matchResults: [{ resultTypeKind: 'After90Minutes', resultOrderID: 1, ...fields }],
      })).toEqual(['0', '0']);
    });

    it('falls back to the running score when the final-result score is missing', () => {
      expect(scoreOf({
        matchResults: [{ resultTypeKind: 'After90Minutes', resultOrderID: 1, scoreTeam1: 4, scoreTeam2: 3 }],
      })).toEqual(['4', '3']);
    });
  });

  it('normalizes BL3 goals by credited team and marks own goals', () => {
    const match = makeMatch({
      goals: [
        {
          scoringTeamId: 1,
          goalGetterName: 'Home Scorer',
          matchMinute: 12,
          isOwnGoal: false,
          isPenalty: false,
        },
        {
          scoringTeamId: 1,
          goalGetterName: 'Home Defender',
          matchMinute: 45,
          isOwnGoal: true,
          isPenalty: false,
        },
        {
          scoringTeamId: 999,
          goalGetterName: 'Unknown Team Scorer',
          matchMinute: 90,
          isOwnGoal: false,
          isPenalty: false,
        },
      ],
    });

    const game = normalizeOpenLigaMatch(match, 'bl3');

    expect(game.goals).toEqual([
      {
        minute: "12'",
        type: { text: 'Goal' },
        team: '1',
        description: 'Home Scorer',
      },
      {
        minute: "45'",
        type: { text: 'Own Goal' },
        team: '2',
        description: 'Home Defender (own goal)',
      },
    ]);
  });

  it('marks a past match pending when its last update predates kickoff', () => {
    const match = makeMatch({
      matchDateTimeUTC: '2026-08-07T17:00:00Z',
      lastUpdateDateTime: '2026-08-07T16:59:00Z',
      matchIsFinished: false,
      matchResults: [],
    });

    const game = normalizeOpenLigaMatch(match, 'del2', new Date('2026-08-07T17:05:00Z'));

    expect(game.status).toMatchObject({
      type: 'STATUS_FINAL',
      completed: true,
      resultsPending: true,
      shortDetail: 'pending results',
    });
    expect(game.homeTeam.score).toBe('-');
    expect(game.awayTeam.score).toBe('-');
  });

  it('interprets timezone-less update timestamps in the OpenLigaDB timezone', () => {
    const match = makeMatch({
      matchDateTimeUTC: '2026-08-07T17:00:00Z',
      lastUpdateDateTime: '2026-08-07T18:59:00',
      matchIsFinished: false,
      matchResults: [],
    });

    const game = normalizeOpenLigaMatch(match, 'del2', new Date('2026-08-07T17:05:00Z'));

    expect(game.status.resultsPending).toBe(true);
    expect(game.homeTeam.score).toBe('-');
    expect(game.awayTeam.score).toBe('-');
  });

  it.each([
    ['kickoff is still in the future', '2026-08-07T17:01:00Z', '2026-08-07T16:59:00Z'],
    ['last update is at kickoff', '2026-08-07T17:00:00Z', '2026-08-07T17:00:00Z'],
    ['last update is after kickoff', '2026-08-07T17:00:00Z', '2026-08-07T17:01:00Z'],
    ['last update is missing', '2026-08-07T17:00:00Z', undefined],
  ])('does not mark results pending when %s', (_case, start, lastUpdate) => {
    const match = makeMatch({
      matchDateTimeUTC: start,
      lastUpdateDateTime: lastUpdate,
      matchIsFinished: false,
      matchResults: [],
    });

    const game = normalizeOpenLigaMatch(match, 'del2', new Date('2026-08-07T17:00:00Z'));

    expect(game.status.resultsPending).toBe(false);
    expect(game.homeTeam.score).toBe('0');
    expect(game.awayTeam.score).toBe('0');
  });

  it('filters matches to the requested local date and reuses the season response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        makeMatch({ matchID: 42, matchDateTimeUTC: '2026-08-07T17:00:00Z' }),
        makeMatch({ matchID: 43, matchDateTimeUTC: '2026-08-08T17:00:00Z' }),
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const augustSeventh = await fetchOpenLigaDbGames('bl3', '20260807');
    const augustEighth = await fetchGames('bl3', '20260808');

    expect(augustSeventh.map(game => game.id)).toEqual(['42']);
    expect(augustEighth.map(game => game.id)).toEqual(['43']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.openligadb.de/getmatchdata/bl3/2026'
    );
  });

  it('uses the season start year for dates before July', () => {
    expect(getOpenLigaDbSeasonYear('20270110')).toBe(2026);
    expect(getOpenLigaDbSeasonYear('20260710')).toBe(2026);
  });

  it('filters a match by the user timezone rather than the German calendar date', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        makeMatch({ matchID: 99, matchDateTimeUTC: '2026-11-30T00:30:00Z' }),
      ],
    });
    vi.stubGlobal('fetch', fetchMock);
    const matchDate = new Date('2026-11-30T00:30:00Z');

    expect(getOpenLigaDbDateKey(matchDate, 'Europe/Berlin')).toBe('20261130');
    expect(getOpenLigaDbDateKey(matchDate, 'America/New_York')).toBe('20261129');
    await expect(
      fetchOpenLigaDbGames('del2', '20261129', { timeZone: 'America/New_York' })
    ).resolves.toMatchObject([{ id: '99' }]);
  });

  it('does not let one cancelled caller cancel a shared season request', async () => {
    let resolveFetch;
    const fetchMock = vi.fn(() => new Promise(resolve => {
      resolveFetch = resolve;
    }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const cancelledRequest = fetchOpenLigaDbGames('bl3', '20260807', { signal: controller.signal });
    const activeRequest = fetchOpenLigaDbGames('bl3', '20260808');

    controller.abort();
    await expect(cancelledRequest).rejects.toMatchObject({ name: 'AbortError' });

    resolveFetch({
      ok: true,
      json: async () => [
        makeMatch({ matchID: 42, matchDateTimeUTC: '2026-08-07T17:00:00Z' }),
        makeMatch({ matchID: 43, matchDateTimeUTC: '2026-08-08T17:00:00Z' }),
      ],
    });

    await expect(activeRequest).resolves.toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('loads one request per league immediately, then limits updates globally to one per minute', async () => {
    vi.useFakeTimers();
    const startupResponses = [];
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });
    for (let index = 0; index < 3; index += 1) {
      fetchMock.mockImplementationOnce(() => new Promise(resolve => {
        startupResponses.push(resolve);
      }));
    }
    vi.stubGlobal('fetch', fetchMock);

    const startupRequests = Promise.all([
      fetchOpenLigaDbGames('bl3', '20260807'),
      fetchOpenLigaDbGames('del', '20260807'),
      fetchOpenLigaDbGames('del2', '20260807'),
    ]);

    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.openligadb.de/getmatchdata/bl3/2026',
      'https://api.openligadb.de/getmatchdata/del/2026',
      'https://api.openligadb.de/getmatchdata/del2/2026',
    ]);
    startupResponses.forEach(resolve => resolve({
      ok: true,
      json: async () => [],
    }));
    await startupRequests;

    const firstUpdate = fetchOpenLigaDbGames('bl3', '20270807');
    const secondUpdate = fetchOpenLigaDbGames('del', '20270807');
    await vi.advanceTimersByTimeAsync(59_999);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(1);
    await firstUpdate;
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    await vi.advanceTimersByTimeAsync(1);
    await secondUpdate;
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('does not request data while the cookie opt-in is disabled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    setOpenLigaDbEnabled(false);

    await expect(fetchOpenLigaDbGames('del2', '20260807')).resolves.toEqual([]);

    expect(isOpenLigaDbEnabled()).toBe(false);
    expect(document.cookie).toContain('openLigaDbEnabled=false');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aborts active OpenLigaDB requests and blocks queued requests when disabled', async () => {
    const fetchMock = vi.fn((_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
        once: true,
      });
    }));
    vi.stubGlobal('fetch', fetchMock);

    const firstRequest = fetchOpenLigaDbGames('bl3', '20260807');
    const queuedRequest = fetchOpenLigaDbGames('bl3', '20270807');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    setOpenLigaDbEnabled(false);

    const results = await Promise.allSettled([firstRequest, queuedRequest]);

    expect(results.every(result => result.status === 'rejected')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(isOpenLigaDbEnabled()).toBe(false);
  });

  it('reports an invalid match list instead of treating it as an empty season', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ matches: [] }),
    }));

    await expect(fetchOpenLigaDbGames('del2', '20260807')).rejects.toThrow(
      'OpenLigaDB returned an invalid match list.'
    );
  });

  it('rejects malformed match entries', () => {
    expect(() => normalizeOpenLigaMatch({ matchID: 42 }, 'del')).toThrow(
      'OpenLigaDB returned a match without an ID or both teams.'
    );
  });

  it.each(['del', 'del2'])('fetches %s through its own OpenLigaDB season endpoint', async league => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [makeMatch()],
    });
    vi.stubGlobal('fetch', fetchMock);

    const games = await fetchGames(league, '20260807');

    expect(games[0].league).toBe(league.toUpperCase());
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://api.openligadb.de/getmatchdata/${league}/2026`
    );
  });
});
