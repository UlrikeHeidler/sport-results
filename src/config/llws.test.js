import { describe, expect, it } from 'vitest';
import {
  API_ENDPOINTS,
  AVAILABLE_LEAGUES,
  DEFAULT_SETTINGS,
  ESPN_STANDINGS_LEAGUES,
  getLeagueColors,
  hasDetailView,
  LEAGUE_COLORS,
  LEAGUE_INFO,
  showsRoundName,
  SPORT_GROUPS,
} from './constants';

describe('Little League World Series', () => {
  it('reads ESPN\'s Little League Baseball scoreboard over https', () => {
    expect(API_ENDPOINTS.llws).toBe('https://site.api.espn.com/apis/site/v2/sports/baseball/llb/scoreboard');
  });

  it('is a baseball league with a label', () => {
    expect(LEAGUE_INFO.llws).toMatchObject({ name: 'LLWS', fullName: 'Little League World Series', sport: 'Baseball' });
  });

  it('can be selected once, in the baseball group, but is not on by default', () => {
    expect(AVAILABLE_LEAGUES.filter(league => league === 'llws')).toHaveLength(1);
    const baseball = SPORT_GROUPS.find(group => group.sport === 'Baseball');
    expect(baseball.leagues).toEqual(['mlb', 'wbc', 'llws']);
    expect(DEFAULT_SETTINGS.selectedLeagues).not.toContain('llws');
  });

  it('uses the baseball palette of MLB', () => {
    expect(LEAGUE_COLORS.llws).toEqual(LEAGUE_COLORS.mlb);
    expect(getLeagueColors('llws').primary).toBe('#002D72');
  });

  it('has no standings, because ESPN publishes none for it', () => {
    expect(Object.hasOwn(ESPN_STANDINGS_LEAGUES, 'llws')).toBe(false);
  });

  it('has no detail button on its tiles but shows the round, while every other league is unchanged', () => {
    expect(hasDetailView('llws')).toBe(false);
    expect(hasDetailView('LLWS')).toBe(false);
    expect(showsRoundName('llws')).toBe(true);
    for (const league of Object.keys(LEAGUE_INFO).filter(key => key !== 'llws')) {
      expect(hasDetailView(league), `detail view of ${league}`).toBe(true);
      expect(showsRoundName(league), `round name of ${league}`).toBe(false);
    }
  });

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', '<img src=x onerror=alert(1)>', '', null, undefined, 7, {}])(
    'answers for the unknown league %j without touching Object.prototype', (league) => {
      expect(hasDetailView(league)).toBe(true);
      expect(showsRoundName(league)).toBe(false);
    },
  );
});
