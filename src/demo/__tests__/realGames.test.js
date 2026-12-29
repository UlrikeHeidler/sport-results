import { describe, expect, it } from 'vitest';
import { ALL_ADAPTERS } from '../adapters';
import { createDemoServer, validateAdapter } from '../createDemoServer';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';
import { normalizeGameSummary } from '../../services/normalizeGameSummary';
import { getPeriodLabel } from '../../services/periodLabels';

const ESPN = 'https://site.api.espn.com';
const todayKey = () => {
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
};
const newServer = () => {
  const server = createDemoServer({ adapters: ALL_ADAPTERS });
  server.pause();
  return server;
};
const scoreboard = (server, adapter) => server.handleRequest(`${ESPN}${adapter.scoreboardPath}?dates=${todayKey()}`);
const summary = (server, adapter) => server.handleRequest(`${ESPN}${adapter.summaryPath}?event=${adapter.eventId}`);

describe('the recorded games', () => {
  it('includes the NCAA overtime games and NHL shootout alongside the original samples', () => {
    expect(ALL_ADAPTERS.map(adapter => adapter.id)).toEqual([
      'nfl', 'fbs', 'nhl', 'nhlshootout', 'mls', 'nba', 'ncaam', 'ncaaw', 'mlb',
    ]);
    for (const adapter of ALL_ADAPTERS) expect(() => validateAdapter(adapter)).not.toThrow();
  });

  it('identifies the selected overtime periods and NHL shootout in their jump markers', () => {
    const ncaaf = ALL_ADAPTERS.find(adapter => adapter.id === 'fbs');
    const ncaam = ALL_ADAPTERS.find(adapter => adapter.id === 'ncaam');
    const ncaaw = ALL_ADAPTERS.find(adapter => adapter.id === 'ncaaw');
    const shootout = ALL_ADAPTERS.find(adapter => adapter.id === 'nhlshootout');

    expect(ncaaf.name).toBe('TTU @ MIA');
    expect(ncaaf.markers.periods).toContainEqual(expect.objectContaining({ label: '2OT start' }));
    expect(ncaam.name).toBe('DEL @ BRY');
    expect(ncaam.markers.periods).toContainEqual(expect.objectContaining({ label: '2OT start' }));
    expect(ncaaw.name).toBe('BTLR @ CREI');
    expect(ncaaw.markers.periods).toContainEqual(expect.objectContaining({ label: 'OT start' }));
    expect(shootout.name).toBe('VGK @ SJ');
    expect(shootout.markers.periods).toContainEqual(expect.objectContaining({ label: 'Shootout start' }));
  });

  it('replays FBS, NCAAM, NCAAW, and NHL shootout states at the right periods', async () => {
    const server = newServer();
    const examples = [
      ['fbs', '2OT start', 6, '2nd Overtime'],
      ['ncaam', '2OT start', 4, '2nd Overtime'],
      ['ncaaw', 'OT start', 5, '1st Overtime'],
    ];

    for (const [id, markerLabel, expectedPeriod, expectedLabel] of examples) {
      const adapter = ALL_ADAPTERS.find(item => item.id === id);
      const marker = adapter.markers.periods.find(item => item.label === markerLabel);
      server.getClock(id).seek(marker.ms);
      const [game] = normalizeScoreboard(await scoreboard(server, adapter), adapter.league);
      expect(game.status.period).toBe(expectedPeriod);
      expect(getPeriodLabel(adapter.league, game.status.period)).toBe(expectedLabel);
    }

    const shootout = ALL_ADAPTERS.find(item => item.id === 'nhlshootout');
    const shootoutMarker = shootout.markers.periods.find(item => item.label === 'Shootout start');
    server.getClock(shootout.id).seek(shootoutMarker.ms);
    const hockeyGames = normalizeScoreboard(await scoreboard(server, shootout), 'nhl');
    const liveGame = hockeyGames.find(game => game.id === shootout.eventId);
    expect(liveGame.status).toMatchObject({ type: 'STATUS_SHOOTOUT', period: 5 });
    expect(getPeriodLabel('nhl', liveGame.status.period, { status: liveGame.status })).toBe('Shootout');
  });

  it('every jump target lies inside its game, in order, with a readable label', () => {
    for (const adapter of ALL_ADAPTERS) {
      const lists = [adapter.markers.periods, ...adapter.markers.groups.map(group => group.items)];
      for (const items of lists) {
        expect(items.length).toBeGreaterThan(0);
        for (const item of items) {
          expect(item.ms).toBeGreaterThanOrEqual(-adapter.pregameMs);
          expect(item.ms).toBeLessThanOrEqual(adapter.endMs);
          expect(item.label.length).toBeGreaterThan(0);
          expect(item.label.length).toBeLessThanOrEqual(90);
        }
        const times = items.map(item => item.ms);
        expect([...times].sort((a, b) => a - b)).toEqual(times);
      }
    }
  });

  it('describe their status at every jump target without throwing', () => {
    for (const adapter of ALL_ADAPTERS) {
      for (const group of [{ items: adapter.markers.periods }, ...adapter.markers.groups]) {
        for (const item of group.items) expect(adapter.describe(item.ms)).toEqual(expect.any(String));
      }
    }
  });
});

describe('all demo games side by side', () => {
  it('each answer their own scoreboard at their own moment, through the real normalizer', async () => {
    const server = newServer();
    const football = ALL_ADAPTERS.find(adapter => adapter.id === 'nfl');
    const hockey = ALL_ADAPTERS.find(adapter => adapter.id === 'nhl');
    const soccer = ALL_ADAPTERS.find(adapter => adapter.id === 'mls');
    const basketball = ALL_ADAPTERS.find(adapter => adapter.id === 'nba');
    const baseball = ALL_ADAPTERS.find(adapter => adapter.id === 'mlb');
    const ncaaf = ALL_ADAPTERS.find(adapter => adapter.id === 'fbs');
    const ncaam = ALL_ADAPTERS.find(adapter => adapter.id === 'ncaam');
    const ncaaw = ALL_ADAPTERS.find(adapter => adapter.id === 'ncaaw');
    const hockeyShootout = ALL_ADAPTERS.find(adapter => adapter.id === 'nhlshootout');
    server.getClock('nfl').seek(football.endMs * 0.5);
    server.getClock('nhl').seek(hockey.endMs * 0.3);
    server.getClock('nhlshootout').seek(hockeyShootout.endMs * 0.7);
    server.getClock('mls').seek(soccer.endMs * 0.8);
    server.getClock('nba').seek(basketball.endMs * 0.6);
    server.getClock('mlb').seek(baseball.endMs * 0.25);

    const games = {
      nfl: normalizeScoreboard(await scoreboard(server, football), 'nfl')[0],
      nhl: normalizeScoreboard(await scoreboard(server, hockey), 'nhl')[0],
      mls: normalizeScoreboard(await scoreboard(server, soccer), 'mls')[0],
      nba: normalizeScoreboard(await scoreboard(server, basketball), 'nba')[0],
      mlb: normalizeScoreboard(await scoreboard(server, baseball), 'mlb')[0],
    };
    expect(games.nfl.situation).toMatchObject({ possessionWhich: expect.stringMatching(/^(home|away)$/) });
    expect(games.nhl.homeTeam.abbreviation).toBe('BOS');
    expect(games.mls.homeTeam.name).toBe('Charlotte FC');
    expect(games.nba.homeTeam.abbreviation).toBe('MIN');
    expect(games.nba.situation.time).toEqual(expect.any(Number));
    expect(games.mlb.homeTeam.abbreviation).toBe('TB');
    expect(games.mlb.situation).toMatchObject({ outs: expect.any(Number), balls: expect.any(Number) });
    expect(normalizeScoreboard(await scoreboard(server, ncaaf), 'fbs')[0].league).toBe('FBS');
    expect(normalizeScoreboard(await scoreboard(server, ncaam), 'ncaam')[0].league).toBe('NCAAM');
    expect(normalizeScoreboard(await scoreboard(server, ncaaw), 'ncaaw')[0].league).toBe('NCAAW');
    expect(normalizeScoreboard(await scoreboard(server, hockeyShootout), 'nhl')).toHaveLength(2);
    for (const game of Object.values(games)) expect(game.status.type).toBeDefined();
  });

  it('moving one game does not move the others', async () => {
    const server = newServer();
    const football = ALL_ADAPTERS.find(adapter => adapter.id === 'nfl');
    const hockey = ALL_ADAPTERS.find(adapter => adapter.id === 'nhl');
    const soccer = ALL_ADAPTERS.find(adapter => adapter.id === 'mls');
    const before = JSON.stringify(await summary(server, hockey)) + JSON.stringify(await summary(server, soccer));
    server.getClock('nfl').seek(football.endMs);
    expect(await scoreboard(server, football)).toMatchObject({ events: [{ status: { type: { completed: true } } }] });
    expect(JSON.stringify(await summary(server, hockey)) + JSON.stringify(await summary(server, soccer))).toBe(before);
  });

  it('answer each summary only on their own path and event id', async () => {
    const server = newServer();
    const football = ALL_ADAPTERS.find(adapter => adapter.id === 'nfl');
    const hockey = ALL_ADAPTERS.find(adapter => adapter.id === 'nhl');
    const hockeyShootout = ALL_ADAPTERS.find(adapter => adapter.id === 'nhlshootout');
    const soccer = ALL_ADAPTERS.find(adapter => adapter.id === 'mls');
    await expect(summary(server, hockeyShootout)).resolves.toBeDefined();
    for (const [adapter, other] of [[football, hockey], [hockey, soccer], [soccer, football]]) {
      await expect(summary(server, adapter)).resolves.toBeDefined();
      await expect(server.handleRequest(`${ESPN}${adapter.summaryPath}?event=${other.eventId}`))
        .rejects.toMatchObject({ status: 404 });
    }
  });

  it('give every game an empty scoreboard on any other day', async () => {
    const server = newServer();
    for (const adapter of ALL_ADAPTERS) {
      const other = await server.handleRequest(`${ESPN}${adapter.scoreboardPath}?dates=20000101`);
      expect(other.events).toEqual([]);
    }
  });

  it('keep every summary free of the finished game while it is still being played', async () => {
    const server = newServer();
    const football = ALL_ADAPTERS.find(adapter => adapter.id === 'nfl');
    const hockey = ALL_ADAPTERS.find(adapter => adapter.id === 'nhl');
    const soccer = ALL_ADAPTERS.find(adapter => adapter.id === 'mls');
    server.getClock('nfl').seek(football.endMs * 0.4);
    server.getClock('nhl').seek(hockey.endMs * 0.4);
    server.getClock('mls').seek(soccer.endMs * 0.4);
    const nfl = await summary(server, football);
    const nhl = await summary(server, hockey);
    const mls = await summary(server, soccer);
    expect(nfl.header.competitions[0].status.type.completed).toBe(false);
    expect(nhl.header.competitions[0].status.type.completed).toBe(false);
    expect(mls.header.competitions[0].status.type.completed).toBe(false);
    expect(nhl.plays.length).toBeLessThan(345);
    expect(mls.keyEvents.length).toBeLessThan(30);
    expect(normalizeGameSummary(nhl)).not.toBeNull();
  });

  it('stay playable from pregame to the last second without a single error', async () => {
    const server = newServer();
    for (const adapter of ALL_ADAPTERS) {
      const clock = server.getClock(adapter.id);
      for (let fraction = -0.02; fraction <= 1.0001; fraction += 0.05) {
        clock.seek(fraction < 0 ? -adapter.pregameMs : adapter.endMs * Math.min(1, fraction));
        const board = normalizeScoreboard(await scoreboard(server, adapter), adapter.league);
        expect(board).toHaveLength(adapter.league === 'nhl' ? 2 : 1);
        await expect(summary(server, adapter)).resolves.toBeDefined();
      }
    }
  });
});
