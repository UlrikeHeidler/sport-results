import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from './apiRequest';

const ok = body => ({ ok: true, json: async () => body });
const status = code => ({ ok: false, status: code });

describe('requestJson retries', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not retry unless asked to', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestJson('/scoreboard')).rejects.toMatchObject({ name: 'NetworkError' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a dropped connection once and returns the second response', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(ok({ events: [] }));
    vi.stubGlobal('fetch', fetchMock);

    const request = requestJson('/scoreboard', { retries: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1); // waiting out the backoff

    await vi.advanceTimersByTimeAsync(800);
    await expect(request).resolves.toEqual({ events: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([429, 500, 503])('retries HTTP %i', async code => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(status(code))
      .mockResolvedValueOnce(ok({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    const request = requestJson('/scoreboard', { retries: 1 });
    await vi.advanceTimersByTimeAsync(800);

    await expect(request).resolves.toEqual({ ok: true });
  });

  it.each([400, 404])('does not retry HTTP %i', async code => {
    const fetchMock = vi.fn().mockResolvedValue(status(code));
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestJson('/scoreboard', { retries: 2 })).rejects.toMatchObject({ status: code });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry an unreadable response body', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => { throw new SyntaxError('Unexpected token'); },
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestJson('/scoreboard', { retries: 2 })).rejects.toMatchObject({
      message: 'The API returned invalid JSON.',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after the configured number of retries and reports the last error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(status(503));
    vi.stubGlobal('fetch', fetchMock);

    const request = requestJson('/scoreboard', { retries: 2 });
    const rejection = expect(request).rejects.toMatchObject({ status: 503 });
    await vi.advanceTimersByTimeAsync(800 + 1600);

    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('stops waiting to retry as soon as the caller aborts', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    const request = requestJson('/scoreboard', { retries: 1, signal: controller.signal });
    const rejection = expect(request).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();

    await rejection;
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
