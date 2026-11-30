/* @vitest-environment jsdom */

import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSoccerTimeline } from '../useSoccerTimeline';
import { fetchGameSummary } from '../../services/sportsApi';
import { ApiError, ErrorSeverity, errorHandler } from '../../utils/errors';

vi.mock('../../services/sportsApi', () => ({
  fetchGameSummary: vi.fn(),
}));

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const keyEvents = [
  { type: { text: 'Goal' }, clock: { displayValue: "12'" }, team: { id: 'h1' }, text: 'Smith scores' },
  { type: { text: 'Yellow Card' }, clock: { displayValue: "34'" }, team: { id: 'a1' }, text: 'Jones booked' },
  { type: { text: 'Red Card' }, period: { displayValue: '2nd Half' }, team: { id: 'a1' }, text: 'Jones off' },
  { type: { text: 'Substitution' }, team: { id: 'h1' } },
  { type: { text: 'Kickoff' }, clock: { displayValue: "0'" }, team: { id: 'h1' }, text: 'Kick off' },
  { clock: { displayValue: "50'" }, team: { id: 'h1' }, text: 'no type at all' },
];

describe('useSoccerTimeline', () => {
  let handleError;

  beforeEach(() => {
    vi.mocked(fetchGameSummary).mockReset();
    handleError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts empty', () => {
    vi.mocked(fetchGameSummary).mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));
    expect(result.current).toEqual([]);
  });

  it('keeps goals, cards and substitutions and maps them to timeline events', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValue({ keyEvents });
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(result.current).toHaveLength(4));
    expect(result.current).toEqual([
      { minute: "12'", type: { text: 'Goal' }, team: 'h1', description: 'Smith scores' },
      { minute: "34'", type: { text: 'Yellow Card' }, team: 'a1', description: 'Jones booked' },
      // minute falls back to the period label, then to an empty string
      { minute: '2nd Half', type: { text: 'Red Card' }, team: 'a1', description: 'Jones off' },
      { minute: '', type: { text: 'Substitution' }, team: 'h1', description: '' },
    ]);
  });

  it('passes the league, event id and an abort signal to the API', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValue({ keyEvents: [] });
    renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalledTimes(1));
    expect(fetchGameSummary).toHaveBeenCalledWith('mls', '123', {
      signal: expect.any(AbortSignal),
    });
  });

  it('leaves the timeline empty when the summary has no key events', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValue({});
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalled());
    expect(result.current).toEqual([]);
  });

  it('leaves the timeline empty when there is no summary', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValue(null);
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalled());
    expect(result.current).toEqual([]);
  });

  it.each(['bl3', 'del', 'DEL2'])('does not call ESPN for the OpenLigaDB league %s', league => {
    const { result } = renderHook(() => useSoccerTimeline(league, '123', 1));
    expect(fetchGameSummary).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);
  });

  it('refetches when the snapshot key changes and aborts the previous request', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValue({ keyEvents: [] });
    const { rerender } = renderHook(
      ({ snapshot }) => useSoccerTimeline('mls', '123', snapshot),
      { initialProps: { snapshot: 1 } },
    );
    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalledTimes(1));
    const firstSignal = vi.mocked(fetchGameSummary).mock.calls[0][2].signal;

    rerender({ snapshot: 2 });
    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalledTimes(2));
    expect(firstSignal.aborted).toBe(true);
  });

  it('clears the timeline when switching to an OpenLigaDB league', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValue({ keyEvents });
    const { result, rerender } = renderHook(
      ({ league }) => useSoccerTimeline(league, '123', 1),
      { initialProps: { league: 'mls' } },
    );
    await waitFor(() => expect(result.current).toHaveLength(4));

    rerender({ league: 'bl3' });
    await waitFor(() => expect(result.current).toEqual([]));
  });

  it('ignores a response that arrives after unmount', async () => {
    const request = deferred();
    vi.mocked(fetchGameSummary).mockReturnValue(request.promise);
    const { result, unmount } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    unmount();
    request.resolve({ keyEvents });
    await request.promise;

    expect(result.current).toEqual([]);
    expect(handleError).not.toHaveBeenCalled();
  });

  it('reports unexpected errors and returns an empty timeline', async () => {
    const boom = new Error('kaboom');
    vi.mocked(fetchGameSummary).mockRejectedValue(boom);
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(handleError).toHaveBeenCalledTimes(1));
    expect(handleError).toHaveBeenCalledWith(boom, ErrorSeverity.HIGH, {
      context: 'Soccer timeline summary',
      eventId: '123',
    });
    expect(result.current).toEqual([]);
  });

  it('wraps non-Error rejections before reporting them', async () => {
    vi.mocked(fetchGameSummary).mockRejectedValue('plain string');
    renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(handleError).toHaveBeenCalledTimes(1));
    const reported = handleError.mock.calls[0][0];
    expect(reported).toBeInstanceOf(Error);
    expect(reported.message).toBe('plain string');
  });

  it('does not report errors the API layer already classified', async () => {
    vi.mocked(fetchGameSummary).mockRejectedValue(new ApiError('HTTP 500', 500, '/summary'));
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalled());
    await waitFor(() => expect(result.current).toEqual([]));
    expect(handleError).not.toHaveBeenCalled();
  });

  it('does not report or clear anything for aborted requests', async () => {
    // jsdom's DOMException is not an instanceof Error, which isAbortError requires
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    vi.mocked(fetchGameSummary).mockRejectedValue(abort);
    const { result } = renderHook(() => useSoccerTimeline('mls', '123', 1));

    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalled());
    expect(result.current).toEqual([]);
    expect(handleError).not.toHaveBeenCalled();
  });
});
