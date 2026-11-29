import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_REQUEST_TIMEOUT_MS } from '../config/constants';
import { requestJson } from './apiRequest';

describe('requestJson', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns parsed JSON for a successful response', async () => {
    const data = { events: [] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => data,
    }));

    await expect(requestJson('/scoreboard')).resolves.toBe(data);
  });

  it('throws an API error for unsuccessful responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }));

    await expect(requestJson('/scoreboard')).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
    });
  });

  it('throws an API error when the response body is invalid JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => { throw new SyntaxError('Unexpected token'); },
    }));

    await expect(requestJson('/scoreboard')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'The API returned invalid JSON.',
    });
  });

  it('throws a timeout error when the request exceeds its deadline', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_endpoint, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })));

    const request = requestJson('/scoreboard');
    const rejection = expect(request).rejects.toMatchObject({
      name: 'TimeoutError',
      timeout: API_REQUEST_TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(API_REQUEST_TIMEOUT_MS);

    await rejection;
  });

  it('propagates caller cancellation without converting it to a timeout', async () => {
    const controller = new AbortController();
    vi.stubGlobal('fetch', vi.fn((_endpoint, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })));

    const request = requestJson('/scoreboard', { signal: controller.signal });
    controller.abort();

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('does not return a response body if cancellation happens while it is being read', async () => {
    const controller = new AbortController();
    let resolveJson;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => new Promise(resolve => { resolveJson = resolve; }),
    }));

    const request = requestJson('/scoreboard', { signal: controller.signal });
    await Promise.resolve();
    await Promise.resolve();
    controller.abort();
    resolveJson({ events: [] });

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});
