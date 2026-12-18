import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../utils/errors';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';
import { demoServer, handleDemoRequest } from '../demoServer';

const adapter = demoServer.getAdapter('nfl');
const DEMO_EVENT_ID = adapter.eventId;

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const localDateKey = () => {
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
};

describe('demo server', () => {
  let fetchSpy;
  beforeEach(() => {
    fetchSpy = vi.fn(() => { throw new Error('demo mode must never touch the network'); });
    vi.stubGlobal('fetch', fetchSpy);
    demoServer.pause();
    demoServer.getClock('nfl').seek(adapter.endMs * 0.4);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    'https://evil.example.com/apis/site/v2/sports/football/nfl/scoreboard',
    'http://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard',
    'https://site.api.espn.com.evil.example/apis/site/v2/sports/football/nfl/scoreboard',
    // Built at runtime: a URL with credentials, without a credential-looking literal in the source.
    `https://${'user'}:${'pass'}@evil.example/x`,
    // eslint-disable-next-line no-script-url
    'javascript:alert(1)',
    'data:application/json,{}',
    'file:///etc/passwd',
    '//site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard',
    'not a url',
    '',
    `${ESPN}/../../../../etc/passwd`,
    `${ESPN}/scoreboard/../summary`,
    'https://site.api.espn.com/apis/v2/sports/football/nfl/standings',
    'https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard',
    'https://api.openligadb.de/getmatchdata/bl1',
    `https://site.api.espn.com/${'a'.repeat(20_000)}`,
  ])('fails closed on %#, without a network call', async endpoint => {
    await expect(handleDemoRequest(endpoint)).rejects.toBeInstanceOf(ApiError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([null, undefined, 42, {}, []])('rejects a non-string endpoint (%#)', async endpoint => {
    await expect(handleDemoRequest(endpoint)).rejects.toBeInstanceOf(ApiError);
  });

  it('only answers summaries for the recorded event', async () => {
    for (const event of ['1', '', '401873120%0d%0a', `${DEMO_EVENT_ID}0`, '<img src=x onerror=alert(1)>', '../x']) {
      await expect(handleDemoRequest(`${ESPN}/summary?event=${encodeURIComponent(event)}`))
        .rejects.toMatchObject({ status: 404 });
    }
    await expect(handleDemoRequest(`${ESPN}/summary`)).rejects.toMatchObject({ status: 404 });
    const summary = await handleDemoRequest(`${ESPN}/summary?event=${DEMO_EVENT_ID}`);
    expect(summary.drives.previous.length).toBeGreaterThan(0);
  });

  it('puts the game on today only', async () => {
    const today = await handleDemoRequest(`${ESPN}/scoreboard?dates=${localDateKey()}`);
    expect(today.events).toHaveLength(1);
    for (const dates of ['20000101', '99999999', "'; DROP TABLE games;--", '<script>']) {
      const other = await handleDemoRequest(`${ESPN}/scoreboard?dates=${encodeURIComponent(dates)}`);
      expect(other.events).toEqual([]);
    }
  });

  it('honours an aborted request', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(handleDemoRequest(`${ESPN}/scoreboard`, { signal: controller.signal })).rejects.toBeDefined();
  });

  it('produces a scoreboard the real normalizer accepts, with live possession', async () => {
    const board = await handleDemoRequest(`${ESPN}/scoreboard?dates=${localDateKey()}`);
    const games = normalizeScoreboard(board, 'nfl');
    expect(games).toHaveLength(1);
    expect(games[0].status).toBeDefined();
    expect(games[0].situation).toMatchObject({ possessionWhich: expect.stringMatching(/^(home|away)$/) });
  });

  it('keeps the same game across calls while time stands still', async () => {
    const first = await handleDemoRequest(`${ESPN}/summary?event=${DEMO_EVENT_ID}`);
    const second = await handleDemoRequest(`${ESPN}/summary?event=${DEMO_EVENT_ID}`);
    expect(second.drives).toEqual(first.drives);
  });
});
