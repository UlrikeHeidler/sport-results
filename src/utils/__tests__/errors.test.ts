/* @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ERROR_MESSAGES } from '../../config/constants';
import {
  ApiError,
  AppError,
  CacheError,
  ErrorHandler,
  ErrorSeverity,
  GameDataError,
  NetworkError,
  TimeoutError,
  ValidationError,
  errorHandler,
  handleApiError,
  handleGameDataError,
  handleValidationError,
  isAbortError,
  reportApiError,
  useErrorHandler,
  withAsyncErrorRecovery,
  withErrorRecovery,
} from '../errors';

// jsdom's DOMException is not an instanceof Error (real browsers' is), so build the
// abort error from a plain Error, which is what isAbortError checks for.
const abortError = () => Object.assign(new Error('The request was aborted.'), { name: 'AbortError' });

const catchError = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error('Expected the function to throw');
};

describe('error classes', () => {
  it('AppError carries message, code, context and a timestamp', () => {
    const error = new AppError('boom', 'SOME_CODE', { a: 1 });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('AppError');
    expect(error.message).toBe('boom');
    expect(error.code).toBe('SOME_CODE');
    expect(error.context).toEqual({ a: 1 });
    expect(new Date(error.timestamp).toISOString()).toBe(error.timestamp);
  });

  it('AppError serialises to JSON with its details', () => {
    const json = new AppError('boom', 'C', { a: 1 }).toJSON();

    expect(json).toMatchObject({ name: 'AppError', message: 'boom', code: 'C', context: { a: 1 } });
    expect(json.stack).toEqual(expect.any(String));
    expect(JSON.parse(JSON.stringify(new AppError('x')))).toMatchObject({ name: 'AppError' });
  });

  it('ApiError records status and endpoint', () => {
    const error = new ApiError('bad', 503, '/scoreboard', { extra: true });

    expect(error.name).toBe('ApiError');
    expect(error.code).toBe('API_ERROR');
    expect(error.status).toBe(503);
    expect(error.endpoint).toBe('/scoreboard');
    expect(error.context).toEqual({ extra: true, status: 503, endpoint: '/scoreboard' });
  });

  it('ApiError.fromResponse builds a message and context from a Response', () => {
    const response = new Response('nope', {
      status: 404,
      statusText: 'Not Found',
      headers: { 'x-test': '1' },
    });
    const error = ApiError.fromResponse(response, '/missing');

    expect(error.message).toBe('HTTP 404: Not Found');
    expect(error.status).toBe(404);
    expect(error.endpoint).toBe('/missing');
    expect(error.context?.['headers']).toMatchObject({ 'x-test': '1' });
  });

  it('NetworkError, CacheError, TimeoutError, ValidationError and GameDataError set their codes and fields', () => {
    expect(new NetworkError('n').code).toBe('NETWORK_ERROR');
    expect(new CacheError('c').code).toBe('CACHE_ERROR');

    const timeout = new TimeoutError('t', 5000, { endpoint: '/x' });
    expect(timeout.code).toBe('TIMEOUT_ERROR');
    expect(timeout.timeout).toBe(5000);
    expect(timeout.context).toEqual({ endpoint: '/x', timeout: 5000 });

    const validation = new ValidationError('v', 'age', -1);
    expect(validation.code).toBe('VALIDATION_ERROR');
    expect(validation.field).toBe('age');
    expect(validation.value).toBe(-1);

    const game = new GameDataError('g', '401', 'nfl');
    expect(game.code).toBe('GAME_DATA_ERROR');
    expect(game.gameId).toBe('401');
    expect(game.league).toBe('nfl');
    expect(game.context).toEqual({ gameId: '401', league: 'nfl' });
  });
});

describe('ErrorHandler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    errorHandler.clearReports();
    vi.mocked(localStorage.setItem).mockReset();
    vi.mocked(localStorage.removeItem).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is a singleton', () => {
    expect(ErrorHandler.getInstance()).toBe(errorHandler);
  });

  it('keeps an AppError as is', () => {
    const error = new ApiError('x', 500);
    errorHandler.handleError(error);
    expect(errorHandler.getRecentErrors()[0]?.error).toBe(error);
  });

  it.each([
    ['fetch failed', 'NETWORK_ERROR'],
    ['request timeout exceeded', 'TIMEOUT_ERROR'],
    ['something else', 'UNKNOWN_ERROR'],
  ])('wraps a plain Error("%s") as %s', (message, code) => {
    errorHandler.handleError(new Error(message));
    const report = errorHandler.getRecentErrors()[0];

    expect(report?.error).toBeInstanceOf(AppError);
    expect(report?.error.code).toBe(code);
    expect(report?.error.message).toBe(message);
  });

  it('records severity, environment details and extra context', () => {
    errorHandler.handleError(new Error('x'), ErrorSeverity.HIGH, { where: 'test' });
    const report = errorHandler.getRecentErrors()[0];

    expect(report?.severity).toBe(ErrorSeverity.HIGH);
    expect(report?.userAgent).toBe(navigator.userAgent);
    expect(report?.url).toBe(window.location.href);
    expect(report?.additionalContext).toEqual({ where: 'test' });
  });

  it('defaults to medium severity', () => {
    errorHandler.handleError(new Error('x'));
    expect(errorHandler.getRecentErrors()[0]?.severity).toBe(ErrorSeverity.MEDIUM);
  });

  it.each([
    [ErrorSeverity.CRITICAL, 'error'],
    [ErrorSeverity.HIGH, 'error'],
    [ErrorSeverity.MEDIUM, 'warn'],
    [ErrorSeverity.LOW, 'log'],
  ] as const)('logs %s errors with console.%s', (severity, method) => {
    errorHandler.handleError(new Error('x'), severity);

    expect(console[method]).toHaveBeenCalledTimes(1);
    expect(console[method]).toHaveBeenCalledWith(
      `[${severity.toUpperCase()}] AppError:`,
      expect.objectContaining({ message: 'x' }),
    );
  });

  it('returns the newest reports first and honours the count', () => {
    errorHandler.handleError(new Error('first'));
    errorHandler.handleError(new Error('second'));
    errorHandler.handleError(new Error('third'));

    expect(errorHandler.getRecentErrors().map(r => r.error.message)).toEqual(['third', 'second', 'first']);
    expect(errorHandler.getRecentErrors(2).map(r => r.error.message)).toEqual(['third', 'second']);
  });

  it('keeps at most 100 reports', () => {
    for (let i = 0; i < 105; i += 1) errorHandler.handleError(new Error(`e${i}`), ErrorSeverity.LOW);

    const reports = errorHandler.getRecentErrors(500);
    expect(reports).toHaveLength(100);
    expect(reports[0]?.error.message).toBe('e104');
  });

  it('stores only the 10 most recent reports in localStorage', () => {
    for (let i = 0; i < 12; i += 1) errorHandler.handleError(new Error(`e${i}`), ErrorSeverity.LOW);

    const calls = vi.mocked(localStorage.setItem).mock.calls;
    const [key, value] = calls[calls.length - 1] ?? [];
    expect(key).toBe('errorReports');
    expect(JSON.parse(String(value))).toHaveLength(10);
  });

  it('does not throw when localStorage fails', () => {
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => { throw new Error('quota'); });
    expect(() => errorHandler.handleError(new Error('x'))).not.toThrow();
    expect(errorHandler.getRecentErrors()).toHaveLength(1);
  });

  it('counts reports by error code', () => {
    errorHandler.handleError(new ApiError('a'));
    errorHandler.handleError(new ApiError('b'));
    errorHandler.handleError(new NetworkError('c'));
    errorHandler.handleError(new AppError('no code'));

    expect(errorHandler.getErrorStats()).toEqual({ API_ERROR: 2, NETWORK_ERROR: 1, UNKNOWN: 1 });
  });

  it('clears reports and the stored copy', () => {
    errorHandler.handleError(new Error('x'));
    errorHandler.clearReports();

    expect(errorHandler.getRecentErrors()).toEqual([]);
    expect(errorHandler.getErrorStats()).toEqual({});
    expect(localStorage.removeItem).toHaveBeenCalledWith('errorReports');
  });

  it('does not throw when clearing the stored copy fails', () => {
    vi.mocked(localStorage.removeItem).mockImplementationOnce(() => { throw new Error('denied'); });
    expect(() => errorHandler.clearReports()).not.toThrow();
  });

  it('has a placeholder error service that resolves quietly', async () => {
    const handler = errorHandler as unknown as { sendToErrorService: (report: unknown) => Promise<void> };
    await expect(handler.sendToErrorService({})).resolves.toBeUndefined();
  });
});

describe('isAbortError', () => {
  it('recognises AbortError instances only', () => {
    expect(isAbortError(abortError())).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError('AbortError')).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
});

describe('reportApiError', () => {
  let handleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    handleError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ignores aborted requests', () => {
    reportApiError(abortError(), 'ctx');
    expect(handleError).not.toHaveBeenCalled();
  });

  it('reports real errors as high severity with context', () => {
    const error = new Error('bad');
    reportApiError(error, 'loading games', '/scoreboard');

    expect(handleError).toHaveBeenCalledWith(error, ErrorSeverity.HIGH, {
      context: 'loading games',
      endpoint: '/scoreboard',
    });
  });

  it('wraps non-Error values in an ApiError', () => {
    reportApiError('went wrong', 'ctx', '/x');
    const reported = handleError.mock.calls[0]?.[0] as ApiError;

    expect(reported).toBeInstanceOf(ApiError);
    expect(reported.message).toBe('went wrong');
    expect(reported.endpoint).toBe('/x');
  });

  it('uses the default API message for empty values', () => {
    reportApiError(undefined, 'ctx');
    const reported = handleError.mock.calls[0]?.[0] as ApiError;

    expect(reported.message).toBe(ERROR_MESSAGES.API_ERROR);
  });
});

describe('handleApiError', () => {
  it('turns a Response into an ApiError', () => {
    const error = catchError(() =>
      handleApiError(new Response('', { status: 500, statusText: 'Server Error' }), '/x'),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(500);
    expect((error as ApiError).endpoint).toBe('/x');
  });

  it('rethrows abort errors untouched', () => {
    const abort = abortError();
    expect(catchError(() => handleApiError(abort))).toBe(abort);
  });

  it('converts timeouts', () => {
    const timeout = Object.assign(new Error('too slow'), { name: 'TimeoutError' });
    const error = catchError(() => handleApiError(timeout, '/x'));

    expect(error).toBeInstanceOf(TimeoutError);
    expect((error as TimeoutError).message).toBe('too slow');
  });

  it('converts TypeErrors and fetch failures to NetworkError', () => {
    const fromType = catchError(() => handleApiError(new TypeError('Failed to parse'), '/x'));
    const fromMessage = catchError(() => handleApiError(new Error('fetch exploded'), '/x'));

    for (const error of [fromType, fromMessage]) {
      expect(error).toBeInstanceOf(NetworkError);
      expect((error as NetworkError).message).toBe(ERROR_MESSAGES.NETWORK_ERROR);
      expect((error as NetworkError).context?.['endpoint']).toBe('/x');
    }
  });

  it('converts any other error to an ApiError keeping its message', () => {
    const error = catchError(() => handleApiError(new Error('weird'), '/x'));
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('weird');
  });

  it('uses the default message for non-Error values', () => {
    const error = catchError(() => handleApiError('???', '/x'));
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe(ERROR_MESSAGES.API_ERROR);
  });
});

describe('handleValidationError and handleGameDataError', () => {
  it('throws a ValidationError with the default or a custom message', () => {
    const withDefault = catchError(() => handleValidationError('name', '')) as ValidationError;
    expect(withDefault).toBeInstanceOf(ValidationError);
    expect(withDefault.message).toBe(ERROR_MESSAGES.VALIDATION_ERROR);
    expect(withDefault.field).toBe('name');

    const custom = catchError(() => handleValidationError('name', '', 'Name required')) as ValidationError;
    expect(custom.message).toBe('Name required');
  });

  it('throws a GameDataError with the default or a custom message', () => {
    const withDefault = catchError(() => handleGameDataError('401', 'nfl')) as GameDataError;
    expect(withDefault).toBeInstanceOf(GameDataError);
    expect(withDefault.message).toBe(ERROR_MESSAGES.INVALID_GAME_DATA);
    expect(withDefault.gameId).toBe('401');
    expect(withDefault.league).toBe('nfl');

    const custom = catchError(() => handleGameDataError('401', 'nfl', 'Missing teams')) as GameDataError;
    expect(custom.message).toBe('Missing teams');
  });
});

describe('useErrorHandler', () => {
  let handleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    handleError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports errors as high severity with the error info', () => {
    const error = new Error('x');
    useErrorHandler().handleError(error, { componentStack: 'stack' });

    expect(handleError).toHaveBeenCalledWith(error, ErrorSeverity.HIGH, {
      errorInfo: { componentStack: 'stack' },
    });
  });

  it('returns the value of a successful async function', async () => {
    await expect(useErrorHandler().handleAsyncError(async () => 42)).resolves.toBe(42);
    expect(handleError).not.toHaveBeenCalled();
  });

  it('reports and rethrows async failures', async () => {
    const error = new Error('async failure');

    await expect(useErrorHandler().handleAsyncError(async () => { throw error; })).rejects.toBe(error);
    expect(handleError).toHaveBeenCalledWith(error, ErrorSeverity.HIGH, { errorInfo: undefined });
  });

  it('exposes clearErrors and getRecentErrors', () => {
    const clear = vi.spyOn(errorHandler, 'clearReports').mockImplementation(() => {});
    const recent = vi.spyOn(errorHandler, 'getRecentErrors').mockReturnValue([]);
    const handler = useErrorHandler();

    handler.clearErrors();
    expect(clear).toHaveBeenCalled();
    expect(handler.getRecentErrors()).toEqual([]);
    expect(recent).toHaveBeenCalled();
  });
});

describe('withErrorRecovery', () => {
  let handleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    handleError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the function result when nothing goes wrong', () => {
    expect(withErrorRecovery(() => 'ok', 'fallback')).toBe('ok');
    expect(handleError).not.toHaveBeenCalled();
  });

  it('returns the fallback and reports at low severity by default', () => {
    const error = new Error('x');
    const result = withErrorRecovery(() => { throw error; }, 'fallback');

    expect(result).toBe('fallback');
    expect(handleError).toHaveBeenCalledWith(error, ErrorSeverity.LOW);
  });

  it('calls a custom error handler instead of the default reporting', () => {
    const onError = vi.fn();
    const error = new Error('x');
    const result = withErrorRecovery(() => { throw error; }, 0, onError);

    expect(result).toBe(0);
    expect(onError).toHaveBeenCalledWith(error);
    expect(handleError).not.toHaveBeenCalled();
  });
});

describe('withAsyncErrorRecovery', () => {
  let handleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    handleError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the resolved value', async () => {
    await expect(withAsyncErrorRecovery(async () => 'ok', 'fallback')).resolves.toBe('ok');
    expect(handleError).not.toHaveBeenCalled();
  });

  it('returns the fallback and reports at low severity by default', async () => {
    const error = new Error('x');
    const result = await withAsyncErrorRecovery(async () => { throw error; }, 'fallback');

    expect(result).toBe('fallback');
    expect(handleError).toHaveBeenCalledWith(error, ErrorSeverity.LOW);
  });

  it('calls a custom error handler instead of the default reporting', async () => {
    const onError = vi.fn();
    const error = new Error('x');
    const result = await withAsyncErrorRecovery(async () => { throw error; }, 'fallback', onError);

    expect(result).toBe('fallback');
    expect(onError).toHaveBeenCalledWith(error);
    expect(handleError).not.toHaveBeenCalled();
  });
});
