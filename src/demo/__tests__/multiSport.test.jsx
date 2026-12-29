import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createDemoServer, validateAdapter } from '../createDemoServer';
import { parseGames } from '../demoMode';
import { buildDemoUrl } from '../demoUrl';
import DemoControls from '../DemoControls';
import DemoSettings from '../DemoSettings';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports';
const SPORTS = {
  hockey: { league: 'nhl', path: 'hockey/nhl', endMs: 9_000_000, periodLabel: 'Period', groups: [['goals', 'Goal'], ['penalties', 'Penalty']] },
  soccer: { league: 'mls', path: 'soccer/usa.1', endMs: 6_000_000, periodLabel: 'Half', groups: [['goals', 'Goal'], ['cards', 'Card']] },
  football: { league: 'nfl', path: 'football/nfl', endMs: 10_000_000, periodLabel: 'Quarter', groups: [['drives', 'Drive'], ['scores', 'Score']] },
};

/** A stand-in for a recorded game of any sport: only the adapter contract, no ESPN knowledge. */
const fakeAdapter = (sport, overrides = {}) => {
  const { league, path, endMs, periodLabel, groups } = SPORTS[sport];
  return {
    id: league, league, label: league.toUpperCase(), name: `${sport} game`, recordedAt: '2026-01-01T00:00Z',
    eventId: `${league.length}${endMs}`,
    scoreboardPath: `/apis/site/v2/sports/${path}/scoreboard`,
    summaryPath: `/apis/site/v2/sports/${path}/summary`,
    pregameMs: 60_000, endMs,
    buildScoreboard: ms => ({ events: [{ id: `${league.length}${endMs}`, atMs: ms, sport }] }),
    buildSummary: ms => ({ atMs: ms, sport }),
    describe: ms => `${sport} at ${Math.round(ms / 1000)}s`,
    markers: {
      periodLabel,
      periods: [{ label: `${periodLabel} 1`, ms: 0 }],
      groups: groups.map(([key, label], index) => ({
        key, label, listLabel: `${label} list`,
        items: [1, 2, 3].map(n => ({ label: `${label} ${n}`, ms: n * 1_000_000 * (index + 1) })),
      })),
    },
    ...overrides,
  };
};

const makeServer = (sports = ['hockey', 'soccer', 'football'], options = {}) =>
  createDemoServer({ adapters: sports.map(sport => fakeAdapter(sport)), now: () => 1_000_000, ...options });

const todayKey = () => {
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
};

describe('parallel games of different sports', () => {
  it('routes every request to its own game and keeps their clocks apart', async () => {
    const server = makeServer();
    server.pause();
    server.getClock('nhl').seek(5_000_000);
    server.getClock('mls').seek(1_000_000);

    const hockey = await server.handleRequest(`${BASE}/hockey/nhl/scoreboard?dates=${todayKey()}`);
    const soccer = await server.handleRequest(`${BASE}/soccer/usa.1/scoreboard?dates=${todayKey()}`);
    const football = await server.handleRequest(`${BASE}/football/nfl/scoreboard`);
    expect(hockey.events[0]).toMatchObject({ sport: 'hockey', atMs: 5_000_000 });
    expect(soccer.events[0]).toMatchObject({ sport: 'soccer', atMs: 1_000_000 });
    expect(football.events[0]).toMatchObject({ sport: 'football', atMs: -60_000 });
  });

  it('answers a summary only for the event of the game that owns the path', async () => {
    const server = makeServer();
    const hockey = server.getAdapter('nhl');
    const soccer = server.getAdapter('mls');
    await expect(server.handleRequest(`${BASE}/hockey/nhl/summary?event=${hockey.eventId}`)).resolves.toMatchObject({ sport: 'hockey' });
    // Another sport's event id on this sport's path is not a recorded event.
    await expect(server.handleRequest(`${BASE}/hockey/nhl/summary?event=${soccer.eventId}`)).rejects.toMatchObject({ status: 404 });
  });

  it('serves multiple games through one league endpoint with independent clocks', async () => {
    const hockey = fakeAdapter('hockey');
    const shootout = fakeAdapter('hockey', {
      id: 'nhlshootout',
      eventId: 'nhl-shootout-event',
      label: 'NHL Shootout',
      buildScoreboard: ms => ({ events: [{ id: 'nhl-shootout-event', atMs: ms, sport: 'shootout' }] }),
      buildSummary: ms => ({ atMs: ms, sport: 'shootout' }),
    });
    const server = createDemoServer({ adapters: [hockey, shootout], now: () => 1_000_000 });
    server.pause();
    server.getClock('nhl').seek(2_000_000);
    server.getClock('nhlshootout').seek(4_000_000);

    const board = await server.handleRequest(`${BASE}/hockey/nhl/scoreboard?dates=${todayKey()}`);
    expect(board.events).toEqual([
      { id: hockey.eventId, atMs: 2_000_000, sport: 'hockey' },
      { id: 'nhl-shootout-event', atMs: 4_000_000, sport: 'shootout' },
    ]);
    await expect(server.handleRequest(`${BASE}/hockey/nhl/summary?event=nhl-shootout-event`))
      .resolves.toEqual({ atMs: 4_000_000, sport: 'shootout' });
  });

  it('moves every game together on shared speed and pause, without changing their positions', () => {
    const server = makeServer();
    server.getClock('nhl').seek(2_000_000);
    server.setSpeed(120);
    expect(['nhl', 'mls', 'nfl'].map(id => server.getClock(id).getSpeed())).toEqual([120, 120, 120]);
    server.pause();
    expect(server.isPaused()).toBe(true);
    server.resume();
    expect(['nhl', 'mls', 'nfl'].every(id => !server.getClock(id).isPaused())).toBe(true);
    expect(server.getClock('nhl').getTime()).toBeGreaterThanOrEqual(2_000_000);
    expect(server.getClock('mls').getTime()).toBeLessThan(2_000_000);
  });

  it('keeps each game within its own length and saves each position under its own key', () => {
    const data = {};
    const storage = { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
    const server = makeServer(['hockey', 'soccer'], { storage });
    server.pause();
    server.getClock('mls').seek(1e12);
    server.getClock('nhl').seek(1e12);
    expect(server.getClock('mls').getTime()).toBe(6_000_000);
    expect(server.getClock('nhl').getTime()).toBe(9_000_000);
    expect(Object.keys(data).sort()).toEqual(['sportsDemoClock:mls', 'sportsDemoClock:nhl']);
  });

  it('fails closed for a sport that was not recorded or not selected', async () => {
    const server = makeServer(['hockey']);
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(server.handleRequest(`${BASE}/soccer/usa.1/scoreboard`)).rejects.toMatchObject({ status: 404 });
    await expect(server.handleRequest(`${BASE}/baseball/mlb/scoreboard`)).rejects.toMatchObject({ status: 404 });
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('adapter contract', () => {
  it('accepts a complete adapter', () => {
    expect(() => validateAdapter(fakeAdapter('hockey'))).not.toThrow();
  });

  it.each([
    ['no adapters', () => createDemoServer({ adapters: [] })],
    ['not an array', () => createDemoServer({ adapters: 'nfl' })],
    ['too many adapters', () => createDemoServer({ adapters: Array.from({ length: 17 }, (_, i) => fakeAdapter('hockey', { id: `g${i}` })) })],
    ['a null adapter', () => validateAdapter(null)],
    ['an unsafe id', () => validateAdapter(fakeAdapter('hockey', { id: '../etc/passwd' }))],
    ['an id with markup', () => validateAdapter(fakeAdapter('hockey', { id: '<img onerror=x>' }))],
    ['an empty path', () => validateAdapter(fakeAdapter('hockey', { scoreboardPath: '' }))],
    ['a missing replay function', () => validateAdapter(fakeAdapter('hockey', { buildSummary: undefined }))],
    ['a zero-length game', () => validateAdapter(fakeAdapter('hockey', { endMs: 0 }))],
    ['a non-finite length', () => validateAdapter(fakeAdapter('hockey', { endMs: Number.NaN }))],
    ['a negative pregame', () => validateAdapter(fakeAdapter('hockey', { pregameMs: -1 }))],
    ['missing markers', () => validateAdapter(fakeAdapter('hockey', { markers: undefined }))],
    ['duplicate ids', () => createDemoServer({ adapters: [fakeAdapter('hockey'), fakeAdapter('hockey')] })],
    ['different leagues on one path', () => createDemoServer({
      adapters: [fakeAdapter('hockey'), fakeAdapter('soccer', { scoreboardPath: fakeAdapter('hockey').scoreboardPath })],
    })],
  ])('rejects %s at startup', (_name, run) => {
    expect(run).toThrow(TypeError);
  });
});

describe('choosing games from the URL', () => {
  const valid = ['nfl', 'nhl', 'mls'];

  it('keeps known ids in the given order without repeats', () => {
    expect(parseGames('mls,nfl,mls', valid)).toEqual(['mls', 'nfl']);
    expect(parseGames(' NHL ', valid)).toEqual(['nhl']);
  });

  it.each([null, undefined, '', ',,,', 'nba', '<script>alert(1)</script>', '../nfl', 'nfl%00', 5, {}])(
    'ignores %j and falls back to all games',
    raw => {
      expect(parseGames(raw, valid)).toBeNull();
    },
  );

  it('drops unknown or hostile ids but keeps the valid ones', () => {
    expect(parseGames('<img src=x>,nhl,__proto__,constructor', valid)).toEqual(['nhl']);
  });

  it('does not read an unbounded list', () => {
    expect(parseGames(`${'x,'.repeat(50_000)}nfl`, valid)).toBeNull();
  });

  it('writes only safe ids into a shared URL', () => {
    const url = new URL(buildDemoUrl('https://localhost/app/', { enabled: true, games: ['nfl', '"><script>', 'nhl', '../x', 7] }));
    expect(url.searchParams.get('games')).toBe('nfl,nhl');
    expect(buildDemoUrl('https://localhost/app/?games=nfl', { enabled: false })).not.toContain('games');
  });
});

describe('playback bar with several sports', () => {
  it('builds its buttons from each game\'s own jump lists, never from football', () => {
    const server = makeServer();
    render(<DemoControls demo={server} />);
    const bar = screen.getByTestId('demo-controls');

    // Tabs appear for several games, in the order they run.
    const tabs = within(screen.getByRole('group', { name: 'Demo games' })).getAllByRole('button');
    expect(tabs.map(tab => tab.textContent)).toEqual(['NHL', 'MLS', 'NFL']);

    // Hockey first: goals and penalties.
    expect(within(bar).getByText('Goal ▶')).toBeInTheDocument();
    expect(within(bar).getByText('Penalty ▶')).toBeInTheDocument();
    expect(within(bar).queryByText('Drive ▶')).toBeNull();

    fireEvent.click(tabs[1]);
    expect(within(bar).getByText('Card ▶')).toBeInTheDocument();
    expect(within(bar).queryByText('Penalty ▶')).toBeNull();

    fireEvent.click(tabs[2]);
    expect(within(bar).getByText('Drive ▶')).toBeInTheDocument();
    expect(within(bar).getByText('Score ▶')).toBeInTheDocument();
  });

  it('jumps only the game it is showing', () => {
    const server = makeServer();
    server.pause();
    server.getClock('nhl').seek(0);
    server.getClock('mls').seek(0);
    render(<DemoControls demo={server} />);
    const tabs = within(screen.getByRole('group', { name: 'Demo games' })).getAllByRole('button');

    fireEvent.click(within(screen.getByTestId('demo-controls')).getByText('Goal ▶'));
    expect(server.getClock('nhl').getTime()).toBe(1_000_000);
    expect(server.getClock('mls').getTime()).toBe(0);

    fireEvent.click(tabs[1]);
    fireEvent.click(within(screen.getByTestId('demo-controls')).getByText('Card ▶'));
    expect(server.getClock('mls').getTime()).toBe(2_000_000);
    expect(server.getClock('nhl').getTime()).toBe(1_000_000);
  });

  it('shows no tabs for a single game', () => {
    render(<DemoControls demo={makeServer(['hockey'])} />);
    expect(screen.queryByRole('group', { name: 'Demo games' })).toBeNull();
  });

  it('shows each game\'s own status line', () => {
    const server = makeServer();
    server.pause();
    server.getClock('nhl').seek(5_000_000);
    render(<DemoControls demo={server} />);
    expect(screen.getByText('hockey at 5000s')).toBeInTheDocument();
  });
});

describe('settings popup with several sports', () => {
  const setup = (running = ['hockey', 'soccer'], all = ['hockey', 'soccer', 'football']) => {
    const server = makeServer(running);
    const navigate = vi.fn();
    server.pause();
    render(
      <DemoSettings demo={server} allAdapters={all.map(sport => fakeAdapter(sport))} activeId="nhl"
        onSelectGame={vi.fn()} onClose={vi.fn()} navigate={navigate} />,
    );
    return { server, navigate };
  };

  it('offers the jump lists of the selected game and labels the period the way that sport does', () => {
    setup();
    expect(screen.getByLabelText('Goal list')).toBeInTheDocument();
    expect(screen.getByLabelText('Penalty list')).toBeInTheDocument();
    expect(screen.getByLabelText('Period')).toBeInTheDocument();
    expect(screen.queryByLabelText('Drive')).toBeNull();
    expect(screen.queryByLabelText('Quarter')).toBeNull();
  });

  it('jumps within the selected game only', () => {
    const { server } = setup();
    fireEvent.change(screen.getByLabelText('Penalty list'), { target: { value: '1' } });
    expect(server.getClock('nhl').getTime()).toBe(4_000_000);
    expect(server.getClock('mls').getTime()).toBe(-60_000);
  });

  it('puts every running game into the shared link', () => {
    setup();
    expect(new URL(screen.getByLabelText('Demo URL').value).searchParams.get('games')).toBe('nhl,mls');
  });

  it('reloads with the extra game when one is ticked, and refuses to untick the last one', () => {
    const { navigate } = setup(['hockey']);
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(3);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[0]).toBeDisabled();

    fireEvent.click(checkboxes[2]);
    expect(new URL(navigate.mock.calls[0][0]).searchParams.get('games')).toBe('nhl,nfl');
  });

  it('restarts every game from the one button', () => {
    const { server } = setup();
    server.getClock('nhl').seek(5_000_000);
    server.getClock('mls').seek(3_000_000);
    fireEvent.click(screen.getByText('⏮ Restart all'));
    expect(server.getClock('nhl').getTime()).toBe(-60_000);
    expect(server.getClock('mls').getTime()).toBe(-60_000);
  });
});
