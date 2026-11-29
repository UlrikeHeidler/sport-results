import {
  ANIMATION_DURATIONS,
  ERROR_MESSAGES,
  isGameFinal,
  isGameInBreak,
  isGameOngoing,
  isGameScheduled,
} from './constants';

describe('application constants', () => {
  it('exposes animation durations from the shared configuration', () => {
    expect(ANIMATION_DURATIONS).toEqual({
      SCORE_CHANGE: 15000,
      STATUS_CHANGE: 10000,
      HIGHLIGHT: 2000,
      TOAST_DEFAULT: 4000,
      MODAL_TRANSITION: 300,
    });
  });

  it('provides shared error messages used by error handling', () => {
    expect(ERROR_MESSAGES.NETWORK_ERROR).toBe(
      'Network error occurred. Please check your connection.',
    );
    expect(ERROR_MESSAGES.INVALID_GAME_DATA).toBe('Invalid game data received.');
  });

  it('preserves the shared game status checks', () => {
    expect(isGameOngoing({ type: 'STATUS_IN_PROGRESS' })).toBe(true);
    expect(isGameOngoing({ type: 'STATUS_HALFTIME' })).toBe(true);
    expect(isGameInBreak({ type: 'STATUS_HALFTIME' })).toBe(true);
    expect(isGameFinal({ type: 'STATUS_FINAL' })).toBe(true);
    expect(isGameFinal({ type: 'STATUS_SCHEDULED', completed: false })).toBe(false);
    expect(isGameScheduled({ type: 'STATUS_SCHEDULED' })).toBe(true);
    expect(isGameScheduled(null)).toBe(false);
  });
});
