import { describe, expect, it } from 'vitest';
import { sanitizeSettings } from './storage';

describe('sanitizeSettings favorites', () => {
  it('keeps valid favorite teams and their remembered names', () => {
    expect(sanitizeSettings({
      favoriteTeams: ['nba5', 'mls183'],
      favoriteTeamNames: { nba5: 'Chicago Bulls (NBA)' },
    })).toEqual({
      favoriteTeams: ['nba5', 'mls183'],
      favoriteTeamNames: { nba5: 'Chicago Bulls (NBA)' },
    });
  });

  it('drops tampered favorite values', () => {
    expect(sanitizeSettings({ favoriteTeams: [1, 2], favoriteTeamNames: ['x'] })).toEqual({});
    expect(sanitizeSettings({ favoriteTeams: 'nba5', favoriteTeamNames: { a: 1 } })).toEqual({});
  });
});
