import { describe, expect, it } from 'vitest';
import { formatScore } from '../gameHelpers';

const scheduled = { type: 'STATUS_SCHEDULED', completed: false };

describe('formatScore', () => {
  it('shows "-" for games that have not started, even when ESPN sends 0 or a real-looking number', () => {
    expect(formatScore({ score: '0' }, scheduled)).toBe('-');
    expect(formatScore({ score: 0 }, scheduled)).toBe('-');
    expect(formatScore({ score: '7' }, scheduled)).toBe('-');
  });

  it('shows the score once the game is live or final', () => {
    expect(formatScore({ score: '0' }, { type: 'STATUS_IN_PROGRESS' })).toBe('0');
    expect(formatScore({ score: '21' }, { type: 'STATUS_FINAL', completed: true })).toBe('21');
  });

  it.each([[undefined], [null], [{}], [{ score: null }], [{ score: '' }]])(
    'falls back to "0" for a started game with team %j', (team) => {
      expect(formatScore(team, { type: 'STATUS_IN_PROGRESS' })).toBe('0');
    });

  it.each([[undefined], [null], [{}], ['junk'], [42]])('tolerates malformed status %j', (status) => {
    expect(formatScore({ score: '3' }, status)).toBe('3');
  });

  it('renders hostile score strings unchanged (React escapes them)', () => {
    expect(formatScore({ score: '<img src=x onerror=alert(1)>' }, { type: 'STATUS_FINAL' }))
      .toBe('<img src=x onerror=alert(1)>');
  });
});

describe('formatScore for games that will not be played', () => {
  it.each(['STATUS_POSTPONED', 'STATUS_CANCELED', 'STATUS_CANCELLED'])('shows "-" for %s', (type) => {
    expect(formatScore({ score: '0' }, { type })).toBe('-');
    expect(formatScore({ score: '3' }, { type })).toBe('-');
  });

  it.each(['STATUS_DELAYED', 'STATUS_SUSPENDED', 'STATUS_RAIN_DELAY'])('keeps the real score for %s (can be mid-game)', (type) => {
    expect(formatScore({ score: '4' }, { type })).toBe('4');
  });
});
