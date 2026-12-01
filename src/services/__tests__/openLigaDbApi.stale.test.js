import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearOpenLigaDbCache,
  fetchOpenLigaDbGames,
  setOpenLigaDbEnabled,
} from '../openLigaDbApi';

const makeMatch = (id, utc) => ({
  matchID: id,
  matchDateTimeUTC: utc,
  matchIsFinished: true,
  team1: { teamId: 1, teamName: 'Home FC', shortName: 'Home', teamIconUrl: '' },
  team2: { teamId: 2, teamName: 'Away FC', shortName: 'Away', teamIconUrl: '' },
  matchResults: [{ resultTypeKind: 'After90Minutes', resultOrderID: 1, pointsTeam1: 1, pointsTeam2: 0 }],
  goals: [],
});

const ok = body => ({ ok: true, json: async () => body });
const PENDING = Symbol('pending');
const settled = async promise => Promise.race([promise, Promise.resolve().then(() => PENDING)]);

describe('OpenLigaDB stale-while-revalidate season cache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setOpenLigaDbEnabled(true);
  });

  afterEach(() => {
    clearOpenLigaDbCache();
    setOpenLigaDbEnabled(false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const primeCache = async fetchMock => {
    fetchMock.mockResolvedValueOnce(ok([makeMatch(1, '2026-11-29T17:00:00Z')]));
    const first = await fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' });
    expect(first.map(game => game.id)).toEqual(['1']);
  };

  it('answers immediately from an expired cache while the refresh is still waiting its turn', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await primeCache(fetchMock);

    await vi.advanceTimersByTimeAsync(61_000);
    fetchMock.mockImplementationOnce(() => new Promise(() => {})); // refresh never finishes

    const result = await settled(fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' }));

    expect(result).not.toBe(PENDING);
    expect(result.map(game => game.id)).toEqual(['1']);
    expect(fetchMock).toHaveBeenCalledTimes(2); // the refresh was started in the background
  });

  it('applies the background refresh to later calls', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await primeCache(fetchMock);

    await vi.advanceTimersByTimeAsync(61_000);
    fetchMock.mockResolvedValueOnce(ok([
      makeMatch(1, '2026-11-29T17:00:00Z'),
      makeMatch(2, '2026-11-29T19:00:00Z'),
    ]));

    const stale = await fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' });
    expect(stale.map(game => game.id)).toEqual(['1']);

    await vi.advanceTimersByTimeAsync(0);
    const fresh = await fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' });
    expect(fresh.map(game => game.id)).toEqual(['1', '2']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waits for fresh data once the cache is older than ten minutes', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await primeCache(fetchMock);

    await vi.advanceTimersByTimeAsync(11 * 60_000);
    let resolveRefresh;
    fetchMock.mockImplementationOnce(() => new Promise(resolve => { resolveRefresh = resolve; }));

    const request = fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' });
    expect(await settled(request)).toBe(PENDING);

    resolveRefresh(ok([makeMatch(7, '2026-11-29T20:00:00Z')]));
    expect((await request).map(game => game.id)).toEqual(['7']);
  });

  it('keeps serving stale data when the background refresh fails, and retries on the next call', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await primeCache(fetchMock);

    await vi.advanceTimersByTimeAsync(61_000);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const stale = await fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' });
    expect(stale.map(game => game.id)).toEqual(['1']);
    await vi.advanceTimersByTimeAsync(0);

    // The failed refresh is forgotten, so the next call starts a new one (after the request spacing).
    fetchMock.mockImplementationOnce(() => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(61_000);
    const again = await fetchOpenLigaDbGames('bl3', '20261129', { timeZone: 'UTC' });
    expect(again.map(game => game.id)).toEqual(['1']);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
