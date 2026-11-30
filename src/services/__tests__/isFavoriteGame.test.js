import { describe, expect, it } from 'vitest';
import { isFavoriteGame } from '../gameUtils';

const game = {
  league: 'NBA',
  homeTeam: { id: '5' },
  awayTeam: { id: '7' },
};

describe('isFavoriteGame', () => {
  it('matches when the home or the away team is a favorite', () => {
    expect(isFavoriteGame(game, ['nba5'])).toBe(true);
    expect(isFavoriteGame(game, ['nba7'])).toBe(true);
    expect(isFavoriteGame(game, ['nba5', 'nba7'])).toBe(true);
  });

  it('matches ids case-insensitively, like hidden teams', () => {
    expect(isFavoriteGame(game, ['NBA5'])).toBe(true);
    expect(isFavoriteGame({ ...game, league: 'nba' }, ['NBA7'])).toBe(true);
  });

  it('does not match the same team id in another league', () => {
    expect(isFavoriteGame({ ...game, league: 'NHL' }, ['nba5'])).toBe(false);
  });

  it('is false for empty, missing or malformed input', () => {
    expect(isFavoriteGame(game, [])).toBe(false);
    expect(isFavoriteGame(game, undefined)).toBe(false);
    expect(isFavoriteGame(null, ['nba5'])).toBe(false);
    expect(isFavoriteGame({ league: 'NBA' }, ['nba5'])).toBe(false);
  });
});
