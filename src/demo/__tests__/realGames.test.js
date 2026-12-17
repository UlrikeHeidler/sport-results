import { describe, expect, it } from 'vitest';
import { ALL_ADAPTERS } from '../adapters';
import { createDemoServer, validateAdapter } from '../createDemoServer';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';
import { normalizeGameSummary } from '../../services/normalizeGameSummary';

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

describe('the five recorded games', () => {
  it('are NFL, NHL, MLS, NBA and MLB, each a complete adapter', () => {
    expect(ALL_ADAPTERS.map(adapter => adapter.league)).toEqual(['nfl', 'nhl', 'mls', 'nba', 'mlb']);
    for (const adapter of ALL_ADAPTERS) expect(() => validateAdapter(adapter)).not.toThrow();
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

describe('all five sports side by side', () => {
  it('each answer their own scoreboard at their own moment, through the real normalizer', async () => {
    const server = newServer();
    const [football, hockey, soccer, basketball, baseball] = ALL_ADAPTERS;
    server.getClock('nfl').seek(football.endMs * 0.5);
    server.getClock('nhl').seek(hockey.endMs * 0.3);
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
    for (const game of Object.values(games)) expect(game.status.type).toBeDefined();
  });

  it('moving one game does not move the others', async () => {
    const server = newServer();
    const [football, hockey, soccer] = ALL_ADAPTERS;
    const before = JSON.stringify(await summary(server, hockey)) + JSON.stringify(await summary(server, soccer));
    server.getClock('nfl').seek(football.endMs);
    expect(await scoreboard(server, football)).toMatchObject({ events: [{ status: { type: { completed: true } } }] });
    expect(JSON.stringify(await summary(server, hockey)) + JSON.stringify(await summary(server, soccer))).toBe(before);
  });

  it('answer each summary only on their own path and event id', async () => {
    const server = newServer();
    const [football, hockey, soccer] = ALL_ADAPTERS;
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
    const [football, hockey, soccer] = ALL_ADAPTERS;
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
        expect(board).toHaveLength(1);
        await expect(summary(server, adapter)).resolves.toBeDefined();
      }
    }
  });
});
