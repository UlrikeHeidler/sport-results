import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GameTileFactory from './GameTileFactory';

// Each tile renders just its own name, so the test can tell which one the factory picked.
vi.mock('./BaseGameTile', () => ({ default: () => 'base' }));
vi.mock('./BaseballGameTile', () => ({ default: () => 'baseball' }));
vi.mock('./BasketballGameTile', () => ({ default: () => 'basketball' }));
vi.mock('./FootballGameTile', () => ({ default: () => 'football' }));
vi.mock('./HockeyGameTile', () => ({ default: () => 'hockey' }));
vi.mock('./SoccerGameTile', () => ({ default: () => 'soccer' }));
vi.mock('../ErrorBoundary', () => ({ GameTileErrorBoundary: ({ children }) => children }));

const tileFor = (league) => {
  const { container, unmount } = render(<GameTileFactory game={{ id: 'g', league, status: {} }} />);
  const text = container.textContent;
  unmount();
  return text;
};

describe('GameTileFactory picks the tile by sport', () => {
  it.each([
    'MLS', 'BUNDESLIGA1', 'BUNDESLIGA2', 'DFB_POKAL', 'UCL', 'FIFA_WORLD',
    'FIFA_WWC', 'UEFA_NATIONS', 'WCQ_UEFA', 'UEFA_EURO', 'fifa_wwc', 'BL3',
  ])('uses the soccer tile for %s', (league) => {
    expect(tileFor(league)).toBe('soccer');
  });

  it.each([
    ['NFL', 'football'], ['FBS', 'football'], ['NHL', 'hockey'], ['DEL', 'hockey'], ['DEL2', 'hockey'],
    ['MLB', 'baseball'], ['WBC', 'baseball'], ['LLWS', 'baseball'], ['NBA', 'basketball'], ['NCAAW', 'basketball'],
  ])('keeps the %s tile', (league, expected) => {
    expect(tileFor(league)).toBe(expected);
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'unknown', '<img src=x onerror=alert(1)>'])(
    'falls back to the plain tile, without throwing, for the league key %j', (league) => {
      expect(tileFor(league)).toBe('base');
    });
});
