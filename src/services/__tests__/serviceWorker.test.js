import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const serviceWorkerSource = readFileSync(
  resolve(process.cwd(), 'public/sw.js'),
  'utf8'
);

const createServiceWorker = (fetchImpl = vi.fn()) => {
  const listeners = {};
  const cache = {
    addAll: vi.fn().mockResolvedValue(undefined),
    put: vi.fn().mockResolvedValue(undefined)
  };
  const caches = {
    open: vi.fn().mockResolvedValue(cache),
    match: vi.fn(),
    keys: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue(true)
  };
  const self = {
    location: { origin: 'https://example.test' },
    clients: { claim: vi.fn().mockResolvedValue(undefined) },
    skipWaiting: vi.fn(),
    addEventListener: vi.fn((name, listener) => {
      listeners[name] = listener;
    })
  };

  runInNewContext(serviceWorkerSource, { self, caches, fetch: fetchImpl, URL });
  return { listeners, cache, caches, fetchImpl };
};

const dispatchFetch = async (listener, request) => {
  let responsePromise;
  listener({
    request,
    respondWith: promise => { responsePromise = promise; }
  });
  return responsePromise;
};

describe('service worker caching', () => {
  it('pre-caches assets at their built output paths', async () => {
    const { listeners, cache } = createServiceWorker();
    let installPromise;

    listeners.install({ waitUntil: promise => { installPromise = promise; } });
    await installPromise;

    expect(cache.addAll).toHaveBeenCalledWith([
      './',
      './index.html',
      './manifest.json',
      './icons/icon-192.svg',
      './icons/icon-512.svg',
      './icons/icon-192.png',
      './icons/icon-512.png',
      './icons/apple-touch-icon.png'
    ]);
  });

  it('does not intercept cross-origin API requests', async () => {
    const { listeners, fetchImpl } = createServiceWorker();
    const responsePromise = await dispatchFetch(listeners.fetch, {
      method: 'GET',
      mode: 'cors',
      url: 'https://site.api.espn.com/apis/site/v2/sports'
    });

    expect(responsePromise).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('caches successful same-origin responses while returning them to the page', async () => {
    const response = { ok: true, clone: vi.fn(() => ({ cached: true })) };
    const fetchImpl = vi.fn().mockResolvedValue(response);
    const { listeners, cache } = createServiceWorker(fetchImpl);
    const request = {
      method: 'GET',
      mode: 'cors',
      url: 'https://example.test/sport-results/assets/app.js'
    };

    await expect(dispatchFetch(listeners.fetch, request)).resolves.toBe(response);

    expect(fetchImpl).toHaveBeenCalledWith(request);
    expect(cache.put).toHaveBeenCalledWith(request, { cached: true });
  });

  it('falls back to the app shell only for failed navigation requests', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    const { listeners, caches } = createServiceWorker(fetchImpl);
    const appShell = { body: 'app shell' };
    caches.match.mockImplementation(request =>
      request === './index.html' ? Promise.resolve(appShell) : Promise.resolve(undefined)
    );

    const response = await dispatchFetch(listeners.fetch, {
      method: 'GET',
      mode: 'navigate',
      url: 'https://example.test/sport-results/scores'
    });

    expect(response).toBe(appShell);
    expect(caches.match).toHaveBeenCalledWith('./index.html');
  });

  it('does not substitute the app shell for failed non-navigation requests', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    const { listeners, caches } = createServiceWorker(fetchImpl);
    caches.match.mockResolvedValue(undefined);

    await expect(dispatchFetch(listeners.fetch, {
      method: 'GET',
      mode: 'cors',
      url: 'https://example.test/sport-results/assets/app.js'
    })).rejects.toThrow('offline');

    expect(caches.match).toHaveBeenCalledTimes(1);
    expect(caches.match).not.toHaveBeenCalledWith('./index.html');
  });
});
