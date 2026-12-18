import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from './apiRequest';
import { ApiError } from '../utils/errors';
import {
  canShowTeamSchedule,
  fetchTeamSchedule,
  getScheduleLeagues,
  parseScheduleEvent,
  pickGames,
} from './teamSchedule';

vi.mock('./apiRequest', () => ({ requestJson: vi.fn() }));

const NOW = Date.parse('2026-12-18T12:00:00Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// requestCachedJson keeps responses per URL, so every test uses its own team id.
let nextTeam = 1000;
const freshTeamId = () => String((nextTeam += 1));

const event = (teamId, { id, offsetMs, state = 'post', own = 2, other = 1, home = true, opponent = 'Rival FC', ...rest } = {}) => ({
  id: String(id),
  date: new Date(NOW + offsetMs).toISOString(),
  competitions: [{
    status: { type: { state, completed: state === 'post', shortDetail: '2nd Half' } },
    competitors: [
      {
        id: teamId, homeAway: home ? 'home' : 'away', winner: own > other,
        score: state === 'pre' ? undefined : { value: own, displayValue: String(own) },
        team: { id: teamId, displayName: 'Our Team', abbreviation: 'OUR' },
      },
      {
        id: '77', homeAway: home ? 'away' : 'home', winner: other > own,
        score: state === 'pre' ? undefined : { value: other, displayValue: String(other) },
        team: { id: '77', displayName: opponent, abbreviation: 'RIV', logos: [{ href: 'https://a.espncdn.com/rival.png' }] },
      },
    ],
  }],
  ...rest,
});

const respondWith = byUrl => requestJson.mockImplementation(async (url) => {
  const key = Object.keys(byUrl).find(part => url.includes(part));
  if (!key) throw new ApiError('HTTP error! status: 400', 400, url);
  const value = byUrl[key];
  if (value instanceof Error) throw value;
  return { events: value };
});

describe('team schedule leagues', () => {
  it('asks every soccer competition for a soccer club', () => {
    expect(getScheduleLeagues('dfb_pokal')).toEqual(
      expect.arrayContaining(['bundesliga1', 'bundesliga2', 'dfb_pokal', 'ucl', 'mls']),
    );
  });

  it('asks the national team competitions together, but not the women\x27s World Cup', () => {
    for (const league of ['fifa_world', 'uefa_nations', 'wcq_uefa', 'uefa_euro']) {
      expect(getScheduleLeagues(league)).toEqual(expect.arrayContaining(['fifa_world', 'uefa_nations', 'wcq_uefa', 'uefa_euro']));
      expect(getScheduleLeagues(league)).not.toContain('fifa_wwc');
    }
    expect(getScheduleLeagues('fifa_wwc')).toEqual(['fifa_wwc']);
  });

  it('never mixes sports or men and women whose team ids overlap', () => {
    expect(getScheduleLeagues('ncaam')).toEqual(['ncaam']);
    expect(getScheduleLeagues('ncaaw')).toEqual(['ncaaw']);
    expect(getScheduleLeagues('nfl')).toEqual(['nfl']);
    expect(getScheduleLeagues('fbs')).toEqual(['fbs']);
  });

  it.each(['__proto__', 'constructor', 'toString', '', null, undefined, 'bl3', '<img src=x>'])(
    'has no schedule for the unsupported league key %s', (league) => {
      expect(getScheduleLeagues(league)).toEqual([]);
    },
  );

  it.each(['../../etc/passwd', '1/../2', 'a b', '1?x=1', '', null, 'x'.repeat(25), '<script>'])(
    'rejects the hostile team id %s before any request is made', async (teamId) => {
      expect(canShowTeamSchedule('nba', teamId)).toBe(false);
      await expect(fetchTeamSchedule({ league: 'nba', teamId })).rejects.toThrow();
      expect(requestJson).not.toHaveBeenCalled();
    },
  );
});

describe('parseScheduleEvent', () => {
  it('turns a finished game into a result with the score from our side', () => {
    const game = parseScheduleEvent(event('5', { id: 1, offsetMs: -DAY, own: 3, other: 1 }), 'nba', '5');
    expect(game).toMatchObject({
      league: 'nba', state: 'post', completed: true, isHome: true, result: 'W',
      score: { own: 3, opponent: 1 }, opponent: { name: 'Rival FC', logo: 'https://a.espncdn.com/rival.png' },
    });
  });

  it('knows a draw, and a loss when we are the away team', () => {
    expect(parseScheduleEvent(event('5', { id: 1, offsetMs: -DAY, own: 1, other: 1 }), 'ucl', '5').result).toBe('D');
    const away = parseScheduleEvent(event('5', { id: 2, offsetMs: -DAY, own: 0, other: 2, home: false }), 'ucl', '5');
    expect(away).toMatchObject({ result: 'L', isHome: false, score: { own: 0, opponent: 2 } });
  });

  it('has no score for a game that has not started', () => {
    const game = parseScheduleEvent(event('5', { id: 3, offsetMs: DAY, state: 'pre' }), 'nba', '5');
    expect(game).toMatchObject({ state: 'pre', completed: false, score: null, result: null });
  });

  it('accepts a score sent as a plain string or number', () => {
    const raw = event('5', { id: 4, offsetMs: -DAY });
    raw.competitions[0].competitors[0].score = '4';
    raw.competitions[0].competitors[1].score = 2;
    expect(parseScheduleEvent(raw, 'nhl', '5').score).toEqual({ own: 4, opponent: 2 });
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['no id', { date: '2026-12-01T00:00Z', competitions: [] }],
    ['no competitions', { id: '1', date: '2026-12-01T00:00Z' }],
    ['a bad date', { ...event('5', { id: 5, offsetMs: 0 }), date: 'not a date' }],
    ['an id with markup', { ...event('5', { id: 6, offsetMs: 0 }), id: '<img src=x onerror=alert(1)>' }],
    ['an unknown status', (() => { const e = event('5', { id: 7, offsetMs: 0 }); e.competitions[0].status.type.state = 'weird'; return e; })()],
    ['three competitors', (() => { const e = event('5', { id: 8, offsetMs: 0 }); e.competitions[0].competitors.push({}); return e; })()],
    ['a game of another team', event('999', { id: 9, offsetMs: 0 })],
  ])('drops an event with %s', (_label, raw) => {
    expect(parseScheduleEvent(raw, 'nba', '5')).toBeNull();
  });

  it('keeps hostile and oversized opponent text as bounded plain text and drops unsafe logos', () => {
    const raw = event('5', { id: 10, offsetMs: -DAY, opponent: `<img src=x onerror=alert(1)>${'x'.repeat(10_000)}` });
    const game = parseScheduleEvent(raw, 'nba', '5');
    expect(game.opponent.name.length).toBeLessThanOrEqual(80);
    expect(game.opponent.name.startsWith('<img src=x')).toBe(true);
  });

  it.each(['data:text/html,<script>alert(1)</script>', 'http://a.espncdn.com/plain-http.png', '//a.espncdn.com/x.png', '/relative.png', 42, {}])(
    'drops the unsafe logo %j', (href) => {
      const raw = event('5', { id: 10, offsetMs: -DAY });
      raw.competitions[0].competitors[1].team.logos = [{ href }];
      expect(parseScheduleEvent(raw, 'nba', '5').opponent.logo).toBe('');
    },
  );

  it.each([-1, 1e9, NaN, 'abc', true, {}, []])('ignores the score value %j', (value) => {
    const raw = event('5', { id: 11, offsetMs: -DAY });
    raw.competitions[0].competitors[0].score = value;
    expect(parseScheduleEvent(raw, 'nba', '5').score).toBeNull();
  });

  it('does not report a result for a postponed or cancelled game', () => {
    const raw = event('5', { id: 12, offsetMs: -DAY });
    raw.competitions[0].status.type.completed = false;
    expect(parseScheduleEvent(raw, 'nba', '5')).toMatchObject({ completed: false, result: null });
  });
});

describe('pickGames', () => {
  const game = (key, offsetMs, extra = {}) => ({
    key, league: 'nba', date: NOW + offsetMs, state: offsetMs < 0 ? 'post' : 'pre', completed: offsetMs < 0, ...extra,
  });

  it('takes the 5 newest results and the 5 soonest games, from any competition', () => {
    const games = [
      ...Array.from({ length: 8 }, (_, i) => game(`past${i}`, -(i + 1) * DAY)),
      ...Array.from({ length: 8 }, (_, i) => game(`next${i}`, (i + 1) * DAY)),
    ];
    const { recent, upcoming } = pickGames(games.sort(() => 0.5 - Math.random()), NOW);
    expect(recent.map(g => g.key)).toEqual(['past0', 'past1', 'past2', 'past3', 'past4']);
    expect(upcoming.map(g => g.key)).toEqual(['next0', 'next1', 'next2', 'next3', 'next4']);
  });

  it('lists a live game first among the upcoming ones and not among the results', () => {
    const live = game('live', -HOUR, { state: 'in', completed: false });
    const { recent, upcoming } = pickGames([game('later', DAY), live], NOW);
    expect(upcoming.map(g => g.key)).toEqual(['live', 'later']);
    expect(recent).toEqual([]);
  });

  it('skips stale "scheduled" games, postponed ones that never got a new status', () => {
    const stale = game('stale', -3 * DAY, { state: 'pre', completed: false });
    expect(pickGames([stale], NOW).upcoming).toEqual([]);
  });

  it('keeps a game once when it is reported twice', () => {
    expect(pickGames([game('a', DAY), game('a', DAY)], NOW).upcoming).toHaveLength(1);
  });
});

describe('fetchTeamSchedule', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('merges the Bundesliga, the cup and the Champions League into one list', async () => {
    const id = freshTeamId();
    respondWith({
      '/ger.1/': [event(id, { id: 1, offsetMs: -2 * DAY }), event(id, { id: 2, offsetMs: 7 * DAY, state: 'pre' })],
      '/ger.dfb_pokal/': [event(id, { id: 3, offsetMs: HOUR, state: 'pre' })],
      '/uefa.champions/': [event(id, { id: 4, offsetMs: 14 * DAY, state: 'pre' }), event(id, { id: 5, offsetMs: -9 * DAY })],
    });

    const { recent, upcoming, failedLeagues } = await fetchTeamSchedule({ league: 'bundesliga1', teamId: id }, { now: NOW });

    expect(recent.map(g => [g.league, g.key])).toEqual([['bundesliga1', 'bundesliga1:1'], ['ucl', 'ucl:5']]);
    expect(upcoming.map(g => g.league)).toEqual(['dfb_pokal', 'bundesliga1', 'ucl']);
    expect(failedLeagues).toEqual([]);
  });

  it('asks soccer for played games and for upcoming fixtures separately', async () => {
    const id = freshTeamId();
    // ESPN answers the plain request with played games only, and `fixture=true` with upcoming ones.
    requestJson.mockImplementation(async (url) => {
      if (!url.includes('/ger.1/')) throw new ApiError('HTTP error! status: 400', 400, url);
      return {
        events: url.includes('fixture=true')
          ? [event(id, { id: 20, offsetMs: 3 * DAY, state: 'pre' }), event(id, { id: 21, offsetMs: 10 * DAY, state: 'pre' })]
          : [event(id, { id: 10, offsetMs: -3 * DAY })],
      };
    });

    const { recent, upcoming } = await fetchTeamSchedule({ league: 'bundesliga1', teamId: id }, { now: NOW });

    expect(recent.map(g => g.key)).toEqual(['bundesliga1:10']);
    expect(upcoming.map(g => g.key)).toEqual(['bundesliga1:20', 'bundesliga1:21']);
    const urls = requestJson.mock.calls.map(([url]) => url).filter(url => url.includes('/ger.1/'));
    expect(urls).toHaveLength(2);
    expect(urls.filter(url => url.includes('fixture=true'))).toHaveLength(1);
  });

  it('treats a competition the team is not in (4xx) as having no games', async () => {
    const id = freshTeamId();
    respondWith({ '/ger.1/': [event(id, { id: 1, offsetMs: -DAY })] }); // everything else: 400
    const result = await fetchTeamSchedule({ league: 'bundesliga1', teamId: id }, { now: NOW });
    expect(result.recent).toHaveLength(1);
    expect(result.failedLeagues).toEqual([]);
  });

  it('keeps the other competitions when one fails and reports it', async () => {
    const id = freshTeamId();
    respondWith({
      '/ger.1/': [event(id, { id: 1, offsetMs: -DAY })],
      '/ger.dfb_pokal/': new ApiError('HTTP error! status: 503', 503, 'x'),
    });
    const result = await fetchTeamSchedule({ league: 'bundesliga1', teamId: id }, { now: NOW });
    expect(result.recent).toHaveLength(1);
    expect(result.failedLeagues).toEqual(['dfb_pokal']);
  });

  it('fails closed when every request fails', async () => {
    const id = freshTeamId();
    requestJson.mockRejectedValue(new ApiError('HTTP error! status: 500', 500, 'x'));
    await expect(fetchTeamSchedule({ league: 'nba', teamId: id })).rejects.toThrow(/could not be loaded/);
  });

  it.each([null, undefined, 'not json', 42, [], { events: 'nope' }, { events: [null, 3, 'x', {}] }])(
    'survives the malformed response %j', async (body) => {
      const id = freshTeamId();
      requestJson.mockResolvedValue(body);
      await expect(fetchTeamSchedule({ league: 'nba', teamId: id }, { now: NOW })).resolves.toMatchObject({ recent: [], upcoming: [] });
    },
  );

  it('bounds an oversized response', async () => {
    const id = freshTeamId();
    requestJson.mockResolvedValue({ events: Array.from({ length: 5000 }, (_, i) => event(id, { id: i + 1, offsetMs: -DAY })) });
    const { recent } = await fetchTeamSchedule({ league: 'nba', teamId: id }, { now: NOW });
    expect(recent).toHaveLength(5);
  });

  it('asks regular season and postseason for sports that are not soccer', async () => {
    const id = freshTeamId();
    requestJson.mockResolvedValue({ events: [] });
    await fetchTeamSchedule({ league: 'fbs', teamId: id }, { now: NOW });
    const urls = requestJson.mock.calls.map(([url]) => url);
    expect(urls).toHaveLength(2);
    expect(urls.some(url => url.includes('seasontype=2'))).toBe(true);
    expect(urls.some(url => url.includes('seasontype=3'))).toBe(true);
    expect(urls.every(url => url.startsWith('https://site.api.espn.com/'))).toBe(true);
  });

  it('rejects when cancelled', async () => {
    const id = freshTeamId();
    const controller = new AbortController();
    controller.abort();
    await expect(fetchTeamSchedule({ league: 'nba', teamId: id }, { signal: controller.signal })).rejects.toThrow();
  });
});
