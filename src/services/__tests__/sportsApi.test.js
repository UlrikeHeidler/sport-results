import { describe, it, expect, vi, afterEach } from 'vitest';
import * as api from '../sportsApi';
import { normalizeGameSummary } from '../normalizeGameSummary';
import { ErrorSeverity, errorHandler } from '../../utils/errors';

const makeEvent = ({ id, date, status, home, away }) => ({
  id,
  date,
  competitions: [
    {
      status,
      situation: {},
      competitors: [
        {
          homeAway: 'home',
          score: home.score,
          team: {
            id: home.id,
            displayName: home.name,
            abbreviation: home.abbrev || home.id,
            logo: home.logo || ''
          }
        },
        {
          homeAway: 'away',
          score: away.score,
          team: {
            id: away.id,
            displayName: away.name,
            abbreviation: away.abbrev || away.id,
            logo: away.logo || ''
          }
        }
      ]
    }
  ]
});

describe('normalizeGameSummary', () => {
  const makeSummary = (teamId, strength) => ({
    boxscore: {
      teams: [
        { team: { id: '37', displayName: 'Vegas Golden Knights' } },
        { team: { id: '8', displayName: 'Los Angeles Kings' } }
      ]
    },
    header: {
      competitions: [{
        competitors: [
          { id: '37', team: { displayName: 'Vegas Golden Knights' } },
          { id: '8', team: { displayName: 'Los Angeles Kings' } }
        ]
      }]
    },
    plays: [{ team: { id: teamId }, strength }]
  });

  it('identifies the team on a power play from play strength', () => {
    const summary = normalizeGameSummary(makeSummary('8', {
      id: '702',
      text: 'Power Play',
      abbreviation: 'power-play'
    }));

    expect(summary.situation).toEqual({
      powerPlay: true,
      powerPlayTeamId: '8',
      powerPlayTeam: 'Los Angeles Kings'
    });
  });

  it('identifies the opponent when a play is shorthanded', () => {
    const summary = normalizeGameSummary(makeSummary('37', {
      id: '703',
      text: 'Shorthanded',
      abbreviation: 'short-handed'
    }));

    expect(summary.situation).toEqual({
      powerPlay: true,
      powerPlayTeamId: '8',
      powerPlayTeam: 'Los Angeles Kings'
    });
  });

  it('clears the power-play indicator at even strength', () => {
    const summary = normalizeGameSummary(makeSummary('37', {
      id: '701',
      text: 'Even Strength',
      abbreviation: 'even-strength'
    }));

    expect(summary.situation).toEqual({
      powerPlay: false,
      powerPlayTeamId: null,
      powerPlayTeam: null
    });
  });
});

describe('sportsApi.fetchAllGames', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete global.fetch;
  });

  it('should preserve yesterday late-night MLB games when they are live or final', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(22, 0, 0, 0);

    const today = new Date();
    today.setHours(20, 0, 0, 0);

    const yesterdayEvent = makeEvent({
      id: 'mlb-overnight-1',
      date: yesterday.toISOString(),
      status: {
        type: { name: 'STATUS_IN_PROGRESS', completed: false },
        displayClock: '2:15',
        period: 10
      },
      home: { id: 'h1', name: 'Home', score: 3 },
      away: { id: 'a1', name: 'Away', score: 2 }
    });

    const todayEvent = makeEvent({
      id: 'mlb-today-1',
      date: today.toISOString(),
      status: {
        type: { name: 'STATUS_SCHEDULED', completed: false },
        displayClock: '',
        period: 0
      },
      home: { id: 'h2', name: 'Home2', score: 0 },
      away: { id: 'a2', name: 'Away2', score: 0 }
    });

    const formatLocalDate = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}${month}${day}`;
    };

    const yesterdayFilter = formatLocalDate(yesterday);
    const todayFilter = formatLocalDate(today);

    const fetchMock = vi.fn((url) => {
      const lowerUrl = String(url).toLowerCase();
      if (lowerUrl.includes(`dates=${yesterdayFilter}`)) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ events: [yesterdayEvent] })
        });
      }

      if (lowerUrl.includes(`dates=${todayFilter}`)) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ events: [todayEvent] })
        });
      }

      return Promise.resolve({ ok: true, json: async () => ({ events: [] }) });
    });

    vi.stubGlobal('fetch', fetchMock);

    const result = await api.fetchAllGames(['mlb']);
    console.log('fetch urls', fetchMock.mock.calls.map(([url]) => url));
    console.log('result mlb', JSON.stringify(result.mlb, null, 2));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.mlb).toBeDefined();
    expect(result.mlb.some((game) => game.id === 'mlb-overnight-1')).toBe(true);
    expect(result.mlb.some((game) => game.id === 'mlb-today-1')).toBe(true);
  });

  it('fetches a selected calendar date and carries only previous-date live games into Today', async () => {
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    const previousDate = new Date(todayDate);
    previousDate.setDate(previousDate.getDate() - 1);
    const todayFilter = api.getDateString(todayDate);
    const previousFilter = api.getDateString(previousDate);
    const previousLive = makeEvent({
      id: 'mlb-previous-live',
      date: new Date(previousDate.getFullYear(), previousDate.getMonth(), previousDate.getDate(), 23).toISOString(),
      status: { type: { name: 'STATUS_IN_PROGRESS', completed: false }, displayClock: '1:00', period: 9 },
      home: { id: 'h1', name: 'Home', score: 2 },
      away: { id: 'a1', name: 'Away', score: 1 }
    });
    const previousScheduled = makeEvent({
      id: 'mlb-previous-scheduled',
      date: new Date(previousDate.getFullYear(), previousDate.getMonth(), previousDate.getDate(), 20).toISOString(),
      status: { type: { name: 'STATUS_SCHEDULED', completed: false }, displayClock: '', period: 0 },
      home: { id: 'h2', name: 'Home2', score: 0 },
      away: { id: 'a2', name: 'Away2', score: 0 }
    });
    const todayGame = makeEvent({
      id: 'mlb-selected-today',
      date: new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate(), 20).toISOString(),
      status: { type: { name: 'STATUS_SCHEDULED', completed: false }, displayClock: '', period: 0 },
      home: { id: 'h3', name: 'Home3', score: 0 },
      away: { id: 'a3', name: 'Away3', score: 0 }
    });
    const fetchMock = vi.fn(url => {
      const requestedDate = new URL(url).searchParams.get('dates');
      const events = requestedDate === previousFilter
        ? [previousLive, previousScheduled]
        : [todayGame];
      return Promise.resolve({ ok: true, json: async () => ({ events }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.fetchAllGames(['mlb'], false, {
      date: api.getDateInputValue(todayDate)
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.mlb.map(game => game.id)).toEqual([
      'mlb-previous-live',
      'mlb-selected-today'
    ]);
  });

  it('requests only the selected scoreboard date when browsing another day', async () => {
    const selectedDate = api.shiftDateInputValue(api.getDateInputValue(), 1);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] })
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.fetchAllGames(['mlb'], false, { date: selectedDate });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('dates')).toBe(
      selectedDate.replaceAll('-', '')
    );
  });

  it('shifts date navigation using local calendar dates across month boundaries', () => {
    expect(api.shiftDateInputValue('2026-12-01', -1)).toBe('2026-11-30');
    expect(api.shiftDateInputValue('2026-11-30', 1)).toBe('2026-12-01');
    expect(api.shiftDateInputValue('2026-03-08', -1)).toBe('2026-03-07');
  });

  it.each(['ncaam', 'ncaaw'])('requests the full Division I scoreboard for %s', async league => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] })
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.fetchGames(league, '20261129');

    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('dates')).toBe('20261129');
    expect(requestUrl.searchParams.get('groups')).toBe('50');
  });

  it('groups multiple-day games without exposing internal request-date metadata', async () => {
    const fetchMock = vi.fn(url => {
      const date = new URL(url).searchParams.get('dates');
      const eventDate = new Date(
        Number(date.slice(0, 4)),
        Number(date.slice(4, 6)) - 1,
        Number(date.slice(6, 8)),
        12
      );

      return Promise.resolve({
        ok: true,
        json: async () => ({
          events: [makeEvent({
            id: `mlb-${date}`,
            date: eventDate.toISOString(),
            status: {
              type: { name: 'STATUS_SCHEDULED', completed: false },
              displayClock: '',
              period: 0
            },
            home: { id: `home-${date}`, name: 'Home', score: 0 },
            away: { id: `away-${date}`, name: 'Away', score: 0 }
          })]
        })
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.fetchAllGames(['mlb'], true);

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result.mlb).toHaveLength(4);
    expect(result.mlb.every(game => !('_requestedDate' in game))).toBe(true);
  });

  it('rejects when a league scoreboard request fails instead of returning an empty league', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }));

    await expect(api.fetchGames('mlb')).rejects.toThrow('HTTP error! status: 503');
    await expect(api.fetchAllGames(['mlb'])).rejects.toThrow('HTTP error! status: 503');
  });

  it('rejects malformed scoreboard responses without an events array', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: 'unexpected API response' }),
    }));

    await expect(api.fetchGames('mlb')).rejects.toThrow('missing events array');
  });

  it('passes request cancellation through to scoreboard fetches', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal('fetch', vi.fn());

    await expect(api.fetchGames('mlb', null, { signal: controller.signal }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('sportsApi.fetchGameSummary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete global.fetch;
  });

  it('shares in-flight and recently fetched summaries for the same event', async () => {
    const summary = { plays: [{ id: 'play-1' }] };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => summary,
    });
    vi.stubGlobal('fetch', fetchMock);

    const requests = [
      api.fetchGameSummary('nhl', 'shared-event-1'),
      api.fetchGameSummary('NHL', 'shared-event-1'),
    ];
    const [first, second] = await Promise.all(requests);
    const cached = await api.fetchGameSummary('nhl', 'shared-event-1');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first).toBe(summary);
    expect(second).toBe(summary);
    expect(cached).toBe(summary);
  });

  it('drops scoreboard filters when building the FBS summary URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ plays: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.fetchGameSummary('fbs', '401874298');

    const requestedUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestedUrl.pathname).toBe('/apis/site/v2/sports/football/college-football/summary');
    expect([...requestedUrl.searchParams]).toEqual([['event', '401874298']]);
  });

  it('keeps a shared summary request alive while any caller remains active', async () => {
    const controller = new AbortController();
    const summary = { plays: [{ id: 'shared-play' }] };
    let resolveResponse;
    const fetchMock = vi.fn((_url, { signal }) => new Promise((resolve, reject) => {
      resolveResponse = () => resolve({
        ok: true,
        json: async () => summary,
      });
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }));
    vi.stubGlobal('fetch', fetchMock);

    const cancelledRequest = api.fetchGameSummary('nhl', 'shared-abort-event', {
      signal: controller.signal,
    });
    const activeRequest = api.fetchGameSummary('NHL', 'shared-abort-event');
    controller.abort();

    await expect(cancelledRequest).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);

    resolveResponse();
    await expect(activeRequest).resolves.toBe(summary);
  });

  it('rejects summary failures instead of returning null', async () => {
    const reportError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }));

    await expect(api.fetchGameSummary('nhl', 'failed-event-1'))
      .rejects.toThrow('HTTP error! status: 503');
    expect(reportError).toHaveBeenCalledOnce();
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'ApiError', status: 503 }),
      ErrorSeverity.HIGH,
      expect.objectContaining({ context: 'fetchGameSummary' }),
    );
  });

  it('rejects an empty summary payload as an invalid API response', async () => {
    vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => null,
    }));

    await expect(api.fetchGameSummary('nhl', 'empty-event-1'))
      .rejects.toMatchObject({ name: 'ApiError' });
  });

  it('propagates cancellation through summary fetches', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal('fetch', vi.fn());

    await expect(api.fetchGameSummary('nhl', 'cancelled-event-1', {
      signal: controller.signal,
    })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
