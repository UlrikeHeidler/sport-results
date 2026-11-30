import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const loadLogger = async () => {
  vi.resetModules();
  return import('../logger');
};

describe('logger', () => {
  beforeEach(() => {
    vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('forwards info, warn and error to the console', async () => {
    const logger = await loadLogger();

    logger.info('a', 1);
    logger.warn('b');
    logger.error('c', { x: 1 });

    expect(console.info).toHaveBeenCalledWith('a', 1);
    expect(console.warn).toHaveBeenCalledWith('b');
    expect(console.error).toHaveBeenCalledWith('c', { x: 1 });
  });

  it('writes debug output outside production', async () => {
    vi.stubEnv('PROD', false);
    const logger = await loadLogger();

    logger.debug('hello', 2);
    expect(console.debug).toHaveBeenCalledWith('hello', 2);
  });

  it('falls back to console.log when console.debug is unavailable', async () => {
    vi.stubEnv('PROD', false);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const original = console.debug;
    console.debug = undefined;
    try {
      const logger = await loadLogger();
      logger.debug('fallback');
      expect(log).toHaveBeenCalledWith('fallback');
    } finally {
      console.debug = original;
    }
  });

  it('drops debug output in production', async () => {
    vi.stubEnv('PROD', true);
    const logger = await loadLogger();

    logger.debug('secret');
    expect(console.debug).not.toHaveBeenCalled();
  });

  it('exposes the same functions on the default export', async () => {
    const logger = await loadLogger();
    expect(logger.default).toEqual({
      debug: logger.debug,
      info: logger.info,
      warn: logger.warn,
      error: logger.error,
    });
  });
});
