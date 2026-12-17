import { beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../clock';

const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    getItem: key => data[key] ?? null,
    setItem: (key, value) => { data[key] = value; },
    data,
  };
};

describe('demo clock', () => {
  let nowMs;
  const now = () => nowMs;
  beforeEach(() => { nowMs = 1_000_000; });

  it('runs `speed` times faster than real time and stops at the end', () => {
    const clock = createClock({ minMs: 0, maxMs: 100_000, speed: 10, now });
    nowMs += 2_000;
    expect(clock.getTime()).toBe(20_000);
    nowMs += 60_000;
    expect(clock.getTime()).toBe(100_000);
    expect(clock.isFinished()).toBe(true);
  });

  it('does not jump when speed or pause changes', () => {
    const clock = createClock({ minMs: 0, maxMs: 1e9, speed: 10, now });
    nowMs += 1_000;
    clock.setSpeed(100);
    expect(clock.getTime()).toBe(10_000);
    clock.pause();
    nowMs += 5_000;
    expect(clock.getTime()).toBe(10_000);
  });

  it('ignores non-finite seeks and speeds and clamps the rest', () => {
    const clock = createClock({ minMs: -10, maxMs: 500, speed: 1, now });
    clock.pause();
    clock.seek(Number.NaN);
    clock.seek('99');
    clock.setSpeed(Number.POSITIVE_INFINITY);
    expect(clock.getTime()).toBe(-10);
    clock.seek(1e12);
    expect(clock.getTime()).toBe(500);
    clock.seek(-1e12);
    expect(clock.getTime()).toBe(-10);
    clock.setSpeed(1e9);
    expect(clock.getSpeed()).toBeLessThanOrEqual(600);
  });

  it('resumes from saved state after a reload', () => {
    const storage = memoryStorage();
    const first = createClock({ minMs: 0, maxMs: 1e9, speed: 10, now, storage });
    first.seek(50_000);
    first.pause();
    const second = createClock({ minMs: 0, maxMs: 1e9, speed: 10, now, storage });
    expect(second.getTime()).toBe(50_000);
    expect(second.isPaused()).toBe(true);
  });

  it.each([
    'not json',
    '{"anchorVirtual":"1","anchorReal":1,"speed":10,"paused":false}',
    '{"anchorVirtual":1e99,"anchorReal":1,"speed":10,"paused":false}',
    '{"anchorVirtual":5,"anchorReal":1,"speed":1e9,"paused":false}',
    '{"anchorVirtual":5,"anchorReal":1,"speed":10,"paused":"yes"}',
    '{"anchorVirtual":null,"anchorReal":null,"speed":null,"paused":null}',
    '[]',
    'null',
    `{"x":"${'a'.repeat(100_000)}"}`,
  ])('ignores tampered saved state %#', saved => {
    const storage = memoryStorage({ sportsDemoClock: saved });
    const clock = createClock({ minMs: 0, maxMs: 1000, speed: 10, now, storage });
    expect(clock.getTime()).toBe(0);
    expect(clock.getSpeed()).toBe(10);
  });

  it('keeps working when storage throws', () => {
    const storage = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('full'); },
    };
    const clock = createClock({ minMs: 0, maxMs: 1000, speed: 10, now, storage });
    clock.seek(500);
    expect(clock.getTime()).toBe(500);
  });
});
