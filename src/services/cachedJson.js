import { requestJson } from './apiRequest';

const CACHE_TTL_MS = 60_000;
const responseCache = new Map();

// Fetches JSON and keeps the response for a minute, so reopening a popup does not hit ESPN again.
export const requestCachedJson = async (url, { signal } = {}) => {
  if (signal?.aborted) {
    throw signal.reason || new DOMException('The request was aborted.', 'AbortError');
  }

  const cached = responseCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const data = await requestJson(url, { signal });
  responseCache.set(url, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  return data;
};
