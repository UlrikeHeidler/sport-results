import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BasketballGameTile from './BasketballGameTile';
import { fetchGameSummary } from '../../services/sportsApi';
import { ApiError, errorHandler } from '../../utils/errors';

vi.mock('./BaseGameTile', () => ({
  default: ({ renderAdditionalInfo }) => renderAdditionalInfo(),
}));

vi.mock('../../services/sportsApi', () => ({
  fetchGameSummary: vi.fn(),
}));

let nextId = 0;
const makeGame = (overrides = {}) => ({
  id: `bb-${nextId += 1}`,
  league: 'ncaam',
  status: { type: 'STATUS_IN_PROGRESS' },
  situation: {
    time: 505,
    lastPlay: {
      id: 'p3',
      probability: { homeWinPercentage: 0.9, awayWinPercentage: 0.1 },
    },
  },
  ...overrides,
});

const makeSummary = () => ({
  plays: [
    { id: 'p1', period: { number: 1 }, clock: { displayValue: '20:00' } },
    { id: 'p2', period: { number: 1 }, clock: { displayValue: '15:00' } },
    { id: 'p3', period: { number: 1 }, clock: { displayValue: '11:35' } },
  ],
  winprobability: [
    { playId: 'p1', homeWinPercentage: 0.5 },
    { playId: 'p2', homeWinPercentage: 0.7 },
    { playId: 'p3', homeWinPercentage: 0.9 },
  ],
});

const pointCount = (container) =>
  (container.querySelector('.win-prob-line')?.getAttribute('points') ?? '')
    .split(' ').filter(Boolean).length;

describe('BasketballGameTile win-probability history', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('loads the earlier history once instead of showing only the live point', async () => {
    fetchGameSummary.mockResolvedValue(makeSummary());
    const { container } = render(<BasketballGameTile game={makeGame()} />);

    // Live data alone gives a single point
    expect(pointCount(container)).toBe(1);
    // The loaded history adds the earlier plays; the live play is not counted twice
    await waitFor(() => expect(pointCount(container)).toBe(3));
    expect(fetchGameSummary).toHaveBeenCalledTimes(1);
    expect(fetchGameSummary.mock.calls[0][0]).toBe('ncaam');
  });

  it('does not fetch a summary for a game that is not live', () => {
    fetchGameSummary.mockResolvedValue(makeSummary());
    render(<BasketballGameTile game={makeGame({ status: { type: 'STATUS_FINAL' } })} />);
    expect(fetchGameSummary).not.toHaveBeenCalled();
  });

  it('does not refetch the history after a remount', async () => {
    fetchGameSummary.mockResolvedValue(makeSummary());
    const game = makeGame();
    const first = render(<BasketballGameTile game={game} />);
    await waitFor(() => expect(pointCount(first.container)).toBe(3));
    first.unmount();

    const second = render(<BasketballGameTile game={game} />);
    expect(pointCount(second.container)).toBe(3);
    expect(fetchGameSummary).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an API error', () => Promise.reject(new ApiError('HTTP error! status: 500', 500))],
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a null body', () => Promise.resolve(null)],
    ['a non-object body', () => Promise.resolve('<html>not json</html>')],
    ['a payload with hostile fields', () => Promise.resolve({
      plays: [{ id: 'p1', period: { number: 1 }, clock: { displayValue: '<img src=x onerror=alert(1)>' } }],
      winprobability: [{ playId: 'p1', homeWinPercentage: 'NaN' }],
    })],
  ])('keeps showing live data when the history load returns %s', async (_label, respond) => {
    const handleError = vi.spyOn(errorHandler, 'handleError').mockImplementation(() => {});
    fetchGameSummary.mockImplementation(respond);
    const { container } = render(<BasketballGameTile game={makeGame()} />);

    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalled());
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(pointCount(container)).toBe(1);
    expect(container.querySelector('.win-prob-graph')).not.toBeNull();
    // ApiError is already reported by fetchGameSummary; anything else must be logged, not swallowed
    if (_label === 'a network failure') expect(handleError).toHaveBeenCalledTimes(1);
  });

  it('cancels the request when the tile unmounts', () => {
    fetchGameSummary.mockReturnValue(new Promise(() => {}));
    const { unmount } = render(<BasketballGameTile game={makeGame()} />);
    const { signal } = fetchGameSummary.mock.calls[0][2];
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });
});
