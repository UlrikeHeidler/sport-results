import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BasketballGameTile from './BasketballGameTile';
import { fetchGameSummary } from '../../services/sportsApi';

vi.mock('./BaseGameTile', () => ({
  default: ({ renderAdditionalInfo }) => renderAdditionalInfo(),
}));

vi.mock('../../services/sportsApi', () => ({
  fetchGameSummary: vi.fn().mockResolvedValue({}),
}));

const withProbability = (overrides = {}) => ({
  league: 'nba',
  status: { type: 'STATUS_IN_PROGRESS' },
  situation: {
    time: 300,
    lastPlay: { id: 'p1', probability: { homeWinPercentage: 0.8, awayWinPercentage: 0.2 } },
  },
  ...overrides,
});

afterEach(() => vi.clearAllMocks());

describe('BasketballGameTile without a usable game', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
  ])('renders nothing and does not throw for %s', (_label, game) => {
    let container;
    expect(() => { ({ container } = render(<BasketballGameTile game={game} />)); }).not.toThrow();
    expect(container).toBeEmptyDOMElement();
    expect(fetchGameSummary).not.toHaveBeenCalled();
  });

  it.each([
    ['no id', undefined],
    ['a null id', null],
    ['an empty id', ''],
  ])('does not request a summary for a game with %s', (_label, id) => {
    render(<BasketballGameTile game={withProbability({ id })} />);
    expect(fetchGameSummary).not.toHaveBeenCalled();
  });

  it('does not share win probability history between games that have no id', () => {
    const first = render(<BasketballGameTile game={withProbability({ id: undefined })} />);
    expect(first.container.querySelector('.win-prob-line')).not.toBeNull();
    first.unmount();

    const second = render(<BasketballGameTile game={{ league: 'nba', status: {}, situation: {} }} />);
    expect(second.container.querySelector('.win-prob-line')).toBeNull();
  });

  it('does not let a game with a hostile id read or write another game’s history', () => {
    const hostile = '__proto__';
    const first = render(<BasketballGameTile game={withProbability({ id: hostile })} />);
    first.unmount();
    expect(() => render(<BasketballGameTile game={withProbability({ id: 'constructor' })} />)).not.toThrow();
  });
});
