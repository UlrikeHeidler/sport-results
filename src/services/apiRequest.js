import { API_REQUEST_TIMEOUT_MS } from '../config/constants';
import { ApiError, AppError, NetworkError, TimeoutError } from '../utils/errors';

const createAbortError = () =>
  new DOMException('The request was aborted.', 'AbortError');

export const requestJson = async (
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
