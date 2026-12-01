import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { incrementalUpdatesManager } from '../incrementalUpdates';
import * as api from '../sportsApi';
import { ApiError, NetworkError } from '../../utils/errors';

const game = (id, league) => ({
  id,
  league,
  homeTeam: { id: `${id}-h`, name: 'Home', score: 0 },
  awayTeam: { id: `${id}-a`, name: 'Away', score: 0 },
  status: { type: 'STATUS_SCHEDULED' },
  date: new Date('2026-11-29T18:00:00Z'),
});

describe('IncrementalUpdatesManager league failure isolation', () => {
  beforeEach(() => {
    Object.defineProperty(global, 'localStorage', {
      value: (() => {
        let store = Object.create(null);
        return {
          getItem: key => store[key] ?? null,
          setItem: (key, value) => { store[key] = String(value); },
          removeItem: key => { delete store[key]; },
          clear: () => { store = Object.create(null); },
        };
      })(),
      writable: true,
    });
    incrementalUpdatesManager.clearCache();
    incrementalUpdatesManager.changeListeners?.clear();
    incrementalUpdatesManager.lastFetch = new Map();
    incrementalUpdatesManager.selectedDate = null;
    incrementalUpdatesManager.requestHistory = [];
    incrementalUpdatesManager.failedLeagues = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the leagues that loaded when another league fails', async () => {
    vi.spyOn(api, 'fetchGames').mockImplementation(async league => {
      if (league === 'bl3') throw new NetworkError('The API request failed.');
      return [game('m1', league.toUpperCase())];
    });

    const result = await incrementalUpdatesManager.getGamesIncremental(['mlb', 'bl3', 'nhl'], true, '2026-11-29');

    expect(result.mlb.map(g => g.id)).toEqual(['m1']);
    expect(result.nhl.map(g => g.id)).toEqual(['m1']);
    expect(result.bl3).toEqual([]);
    expect(incrementalUpdatesManager.getFailedLeagues()).toEqual(['bl3']);
  });

  it('clears the failed-league list once everything loads again', async () => {
    const fetchMock = vi.spyOn(api, 'fetchGames');
    fetchMock.mockImplementation(async league => {
      if (league === 'bl3') throw new NetworkError('The API request failed.');
      return [game('m1', league.toUpperCase())];
    });
    await incrementalUpdatesManager.getGamesIncremental(['mlb', 'bl3'], true, '2026-11-29');
    expect(incrementalUpdatesManager.getFailedLeagues()).toEqual(['bl3']);

    fetchMock.mockImplementation(async league => [game('m1', league.toUpperCase())]);
    await incrementalUpdatesManager.getGamesIncremental(['mlb', 'bl3'], true, '2026-11-29');
    expect(incrementalUpdatesManager.getFailedLeagues()).toEqual([]);
  });

  it('throws an error that names the leagues when every league fails', async () => {
    vi.spyOn(api, 'fetchGames').mockRejectedValue(new NetworkError('The API request failed.'));

    const error = await incrementalUpdatesManager
      .getGamesIncremental(['nhl', 'bl3'], true, '2026-11-29')
      .catch(caught => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe('Could not load NHL, BL3: The API request failed.');
  });

  it('still rejects with the abort error when the request was cancelled', async () => {
    const abort = Object.assign(new Error('The request was aborted.'), { name: 'AbortError' });
    vi.spyOn(api, 'fetchGames').mockImplementation(async league => {
      if (league === 'nhl') throw abort;
      return [game('m1', league.toUpperCase())];
    });

    await expect(
      incrementalUpdatesManager.getGamesIncremental(['mlb', 'nhl'], true, '2026-11-29')
    ).rejects.toBe(abort);
  });

  it('records the failing endpoint and the browser reason in the request history', async () => {
    vi.spyOn(api, 'fetchGames').mockRejectedValue(
      new NetworkError('The API request failed.', {
        endpoint: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard',
        originalError: 'Failed to fetch',
      })
    );

    await incrementalUpdatesManager
      .getGamesIncremental(['nhl'], true, '2026-11-29')
      .catch(() => {});

    const [sample] = incrementalUpdatesManager.getRequestHistory();
    expect(sample).toMatchObject({
      league: 'nhl',
      status: 'failed',
      failure: {
        message: 'The API request failed.',
        endpoint: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard',
        reason: 'Failed to fetch',
      },
    });
  });
});
