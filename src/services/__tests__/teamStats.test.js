import { describe, expect, it } from 'vitest';
import { getFormColor, getTeamForm } from '../teamStats';

describe('getTeamForm', () => {
  it('returns an empty list until a real form API is wired in', () => {
    expect(getTeamForm('123', 'nfl')).toEqual([]);
    expect(getTeamForm()).toEqual([]);
  });
});

describe('getFormColor', () => {
  it.each([
    ['W', '#28a745'],
    ['L', '#dc3545'],
    ['D', '#ffc107'],
  ])('maps %s to %s', (result, color) => {
    expect(getFormColor(result)).toBe(color);
  });

  it.each(['X', '', 'w', null, undefined])('falls back to grey for %p', result => {
    expect(getFormColor(result)).toBe('#6c757d');
  });
});
