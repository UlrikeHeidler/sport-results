import { API_REQUEST_TIMEOUT_MS } from '../config/constants';
import { ApiError, AppError, NetworkError, TimeoutError } from '../utils/errors';

const DEFAULT_RETRY_DELAY_MS = 800;

const createAbortError = () =>
  new DOMException('The request was aborted.', 'AbortError');

const requestJsonOnce = async (
  endpoint,
  { signal, timeoutMs = API_REQUEST_TIMEOUT_MS } = {},
) => {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort(signal.reason);

  if (signal?.aborted) {
    throw signal.reason || createAbortError();
  }

  signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(endpoint, { signal: controller.signal });
    if (controller.signal.aborted) {
      throw controller.signal.reason || createAbortError();
    }
    if (!response.ok) {
      throw new ApiError(
        `HTTP error! status: ${response.status}`,
        response.status,
        endpoint,
      );
    }

    try {
      const data = await response.json();
      if (controller.signal.aborted) {
        throw controller.signal.reason || createAbortError();
      }
      return data;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new ApiError('The API returned invalid JSON.', undefined, endpoint, {
          cause: error.message,
        });
      }
      throw error;
    }
  } catch (error) {
    if (timedOut) {
      throw new TimeoutError(
        `Request timed out after ${timeoutMs}ms.`,
        timeoutMs,
        { endpoint },
      );
    }
    if (signal?.aborted) {
      throw signal.reason || error || createAbortError();
    }
    if (error instanceof AppError) throw error;
    if (error instanceof Error && error.name === 'AbortError') throw error;
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new TimeoutError(error.message, timeoutMs, { endpoint });
    }
    throw new NetworkError('The API request failed.', {
      endpoint,
      originalError: error instanceof Error ? error.message : String(error),
    });
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', abortFromCaller);
  }
};

// Transient failures only: dropped connections, rate limiting and server errors. Timeouts are not
// retried (that would double the wait) and neither are 4xx responses or unreadable bodies.
const isRetryable = error =>
  error instanceof NetworkError ||
  (error instanceof ApiError &&
    (error.status === 408 || error.status === 429 || error.status >= 500));

const waitBeforeRetry = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) {
    reject(signal.reason || createAbortError());
    return;
  }
  const onAbort = () => {
    clearTimeout(timeoutId);
    reject(signal.reason || createAbortError());
  };
  const timeoutId = setTimeout(() => {
    signal?.removeEventListener('abort', onAbort);
    resolve();
  }, ms);
  signal?.addEventListener('abort', onAbort, { once: true });
});

// Development only: `?demo=true` answers from recorded responses (src/demo) instead of the network.
// `import.meta.env.DEV` is false in production builds, so Vite drops this flag, the branch below
// and the whole src/demo folder from the deployed bundle.
const DEMO_MODE =
  import.meta.env.DEV &&
  new URLSearchParams(globalThis.location?.search ?? '').get('demo') === 'true';

/**
 * Fetch JSON with a timeout. `retries` (default 0) re-attempts transient failures with a short
 * linear backoff; leave it off for rate-limited APIs such as OpenLigaDB.
 */
export const requestJson = async (
  endpoint,
  { signal, timeoutMs, retries = 0, retryDelayMs = DEFAULT_RETRY_DELAY_MS } = {},
) => {
  if (DEMO_MODE) {
    const { handleDemoRequest } = await import('../demo/demoServer');
    return handleDemoRequest(endpoint, { signal });
  }
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await requestJsonOnce(endpoint, { signal, timeoutMs });
    } catch (error) {
      if (attempt >= retries || !isRetryable(error)) throw error;
      await waitBeforeRetry(retryDelayMs * (attempt + 1), signal);
    }
  }
};
