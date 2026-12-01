import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { incrementalUpdatesManager } from '../incrementalUpdates';
import * as api from '../sportsApi';

const FINAL = { type: 'STATUS_FINAL', completed: true };
const LIVE = { type: 'STATUS_IN_PROGRESS', completed: false };
const SCHEDULED = { type: 'STATUS_SCHEDULED', completed: false };

const game = (id, status, hour = 20) => ({
  id,
  league: 'NHL',
  homeTeam: { id: `${id}-h`, name: 'Home', score: 0 },
  awayTeam: { id: `${id}-a`, name: 'Away', score: 0 },
  status,
  date: new Date(2026, 10, 29, hour, 0),
});

describe('IncrementalUpdatesManager yesterday carryover requests', () => {
  const today = api.getDateString(new Date());
  const yesterday = api.getPreviousDateFilter(today);
  let fetchMock;

  const refresh = () => incrementalUpdatesManager.fetchAndUpdateLeague('nhl', today);
  const callsFor = date => fetchMock.mock.calls.filter(([, requested]) => requested === date).length;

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
    incrementalUpdatesManager.inFlightRequests.clear();
    incrementalUpdatesManager.requestHistory = [];
    fetchMock = vi.spyOn(api, 'fetchGames');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('requests yesterday only once while all of its games are final', async () => {
    fetchMock.mockImplementation(async (_league, date) =>
      date === yesterday ? [game('old', FINAL, 20)] : [game('new', SCHEDULED)]);

    await refresh();
    await refresh();
    await refresh();

    expect(callsFor(today)).toBe(3);
    expect(callsFor(yesterday)).toBe(1);
  });

  it('keeps requesting yesterday while one of its games is still live', async () => {
    fetchMock.mockImplementation(async (_league, date) =>
      date === yesterday ? [game('late', LIVE, 23)] : []);

    await refresh();
    await refresh();

    expect(callsFor(yesterday)).toBe(2);
  });

  it('picks up a game that finishes after the previous request', async () => {
    let yesterdayStatus = LIVE;
    fetchMock.mockImplementation(async (_league, date) =>
      date === yesterday ? [game('late', yesterdayStatus, 23)] : []);

    const first = await refresh();
    expect(first.games.map(g => g.id)).toEqual(['late']); // live carryover shown

    yesterdayStatus = FINAL;
    await refresh();
    await refresh();

    expect(callsFor(yesterday)).toBe(2); // refetched once more, then cached as final
  });

  it('refetches yesterday after ten minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fetchMock.mockImplementation(async (_league, date) =>
      date === yesterday ? [game('old', FINAL, 20)] : []);

    await refresh();
    vi.setSystemTime(Date.now() + 9 * 60_000);
    await refresh();
    expect(callsFor(yesterday)).toBe(1);

    vi.setSystemTime(Date.now() + 2 * 60_000);
    await refresh();
    expect(callsFor(yesterday)).toBe(2);
  });

  it('never fetches yesterday when another day is selected', async () => {
    fetchMock.mockResolvedValue([]);
    const otherDay = api.getPreviousDateFilter(today);

    await incrementalUpdatesManager.fetchAndUpdateLeague('nhl', otherDay);

    expect(callsFor(api.getPreviousDateFilter(otherDay))).toBe(0);
  });
});
