import {
  ANIMATION_DURATIONS,
  ERROR_MESSAGES,
  DETAIL_CONTENT_LEAGUES,
  HALFTIME_RULES,
  LEAGUES_BY_SPORT,
  LEAGUE_PERIOD_FORMATS,
  SHARED_TEAM_ID_FAMILIES,
  getLeagueSport,
  isGameFinal,
  isGameInBreak,
  isGameOngoing,
  isGameScheduled,
} from './constants';

describe('application constants', () => {
  it('derives league sport memberships from the canonical league metadata', () => {
    expect(LEAGUES_BY_SPORT.Football).toEqual(['nfl', 'fbs', 'fcs']);
    expect(getLeagueSport('NCAAW')).toBe('Basketball');
    expect(getLeagueSport('__proto__')).toBeNull();
  });

  it('keeps reusable period formats and halftime rules in shared league config', () => {
    expect(LEAGUE_PERIOD_FORMATS.ncaam).toMatchObject({
      unit: 'half',
      regulationPeriods: 2,
      periodSeconds: 1200,
      overtimeSeconds: 300,
    });
    expect(HALFTIME_RULES.ncaam.period).toBe(1);
    expect(HALFTIME_RULES.nfl.superBowlDurationSeconds).toBe(1800);
  });

  it('keeps detail-view support exceptions explicit without repeating sport memberships', () => {
    expect(DETAIL_CONTENT_LEAGUES.Football).toEqual(LEAGUES_BY_SPORT.Football);
    expect(DETAIL_CONTENT_LEAGUES.Soccer).not.toContain('bl3');
    expect(DETAIL_CONTENT_LEAGUES.Hockey).toEqual(['nhl']);
  });

  it('keeps team-ID sharing families centrally configured', () => {
    expect(SHARED_TEAM_ID_FAMILIES.find(family => family.scope === 'cfb').leagues)
      .toEqual(['fbs', 'fcs']);
  });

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
