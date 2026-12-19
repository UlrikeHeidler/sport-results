import { describe, expect, it } from 'vitest';
import {
  API_ENDPOINTS,
  AVAILABLE_LEAGUES,
  ESPN_STANDINGS_LEAGUES,
  getLeagueColors,
  LEAGUE_COLORS,
  LEAGUE_INFO,
  OPENLIGADB_LEAGUES,
  SPORT_GROUPS,
} from './constants';

const NEW_SOCCER_LEAGUES = {
  fifa_wwc: { slug: 'fifa.wwc', name: 'WWC' },
  uefa_nations: { slug: 'uefa.nations', name: 'UNL' },
  wcq_uefa: { slug: 'fifa.worldq.uefa', name: 'WCQ UEFA' },
  uefa_euro: { slug: 'uefa.euro', name: 'EURO' },
};

// The red of MLS and the German Bundesliga: what the league pill, tile border and badges are drawn in.
const SOCCER_RED = '#D20515';

describe('national team competitions', () => {
  describe.each(Object.entries(NEW_SOCCER_LEAGUES))('%s', (league, { slug, name }) => {
    it('reads the scoreboard and standings of its ESPN competition over https', () => {
      expect(API_ENDPOINTS[league]).toBe(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`);
      expect(ESPN_STANDINGS_LEAGUES[league]).toEqual({
        standingsEndpoint: `https://site.api.espn.com/apis/v2/sports/soccer/${slug}/standings`,
        tableFormat: 'points',
      });
    });

    it('is a soccer competition with a label and colours', () => {
      expect(LEAGUE_INFO[league]).toMatchObject({ name, sport: 'Soccer' });
      expect(LEAGUE_INFO[league].fullName).toMatch(/\S/);
      expect(LEAGUE_COLORS[league].primary).toMatch(/^#[0-9a-f]{6}$/i);
    });

    it('can be selected, once, in the soccer group', () => {
      expect(AVAILABLE_LEAGUES.filter(item => item === league)).toHaveLength(1);
      const soccer = SPORT_GROUPS.filter(group => group.sport === 'Soccer').flatMap(group => group.leagues);
      expect(soccer.filter(item => item === league)).toHaveLength(1);
    });
  });

  describe('league colour', () => {
    const leaguesOf = sport => Object.keys(LEAGUE_INFO).filter(league => LEAGUE_INFO[league].sport === sport);

    it.each(leaguesOf('Soccer'))('draws the soccer league %s in the MLS and Bundesliga red', (league) => {
      expect(LEAGUE_COLORS[league].primary).toBe(SOCCER_RED);
      expect(getLeagueColors(league).primary).toBe(SOCCER_RED);
      // Same palette as MLS, so the other fields cannot drift either.
      expect(LEAGUE_COLORS[league]).toEqual(LEAGUE_COLORS.mls);
    });

    // One palette per sport: the one of its main league, shared by all the others.
    it.each([
      ['Football', 'nfl', '#013369'],
      ['Hockey', 'nhl', '#7B3FBF'],
      ['Baseball', 'mlb', '#002D72'],
      ['Basketball', 'nba', '#614304'],
      ['Soccer', 'mls', SOCCER_RED],
    ])('gives every %s league the palette of %s', (sport, mainLeague, primary) => {
      expect(LEAGUE_COLORS[mainLeague].primary).toBe(primary);
      const leagues = leaguesOf(sport);
      expect(leagues).toContain(mainLeague);
      expect(leagues.length).toBeGreaterThan(0);
      for (const league of leagues) {
        expect(LEAGUE_COLORS[league], `palette of ${league}`).toEqual(LEAGUE_COLORS[mainLeague]);
      }
    });

    it('applies the hockey palette to the German leagues, and the basketball one to college basketball', () => {
      expect(LEAGUE_COLORS.del).toEqual(LEAGUE_COLORS.nhl);
      expect(LEAGUE_COLORS.del2).toEqual(LEAGUE_COLORS.nhl);
      expect(LEAGUE_COLORS.ncaam).toEqual(LEAGUE_COLORS.nba);
      expect(LEAGUE_COLORS.ncaaw).toEqual(LEAGUE_COLORS.nba);
      expect(LEAGUE_COLORS.fbs).toEqual(LEAGUE_COLORS.nfl);
      expect(LEAGUE_COLORS.fcs).toEqual(LEAGUE_COLORS.nfl);
      expect(LEAGUE_COLORS.wbc).toEqual(LEAGUE_COLORS.mlb);
    });

    it('keeps the sports visually distinct from each other', () => {
      const primaries = ['nfl', 'nhl', 'mlb', 'nba', 'mls'].map(league => LEAGUE_COLORS[league].primary);
      expect(new Set(primaries).size).toBe(primaries.length);
    });

    it('has a palette for every league in the league config', () => {
      for (const league of Object.keys(LEAGUE_INFO)) {
        expect(LEAGUE_COLORS, `colours of ${league}`).toHaveProperty(league);
        expect(LEAGUE_COLORS[league].primary).toMatch(/^#[0-9a-f]{6}$/i);
      }
    });

    it('gives every league its own copy of its palette, so changing one cannot change another', () => {
      const palettes = Object.values(LEAGUE_COLORS);
      expect(new Set(palettes).size).toBe(palettes.length);
    });

    it.each(['__proto__', 'constructor', 'toString', '<img src=x onerror=alert(1)>', '', null, undefined])(
      'gives the unknown league %j the default colours, never an inherited object', (league) => {
        expect(getLeagueColors(league)).toBe(LEAGUE_COLORS.nfl);
      },
    );
  });

  it('has a scoreboard, label and colours for every selectable league that ESPN serves', () => {
    for (const league of AVAILABLE_LEAGUES.filter(item => !OPENLIGADB_LEAGUES.includes(item))) {
      expect(API_ENDPOINTS, `endpoint of ${league}`).toHaveProperty(league);
      expect(LEAGUE_INFO, `info of ${league}`).toHaveProperty(league);
      expect(LEAGUE_COLORS, `colours of ${league}`).toHaveProperty(league);
    }
  });

  it('lists every league of a sport group as selectable', () => {
    for (const group of SPORT_GROUPS) {
      for (const league of group.leagues) expect(AVAILABLE_LEAGUES).toContain(league);
    }
  });

  it('never offers a league twice', () => {
    expect(new Set(AVAILABLE_LEAGUES).size).toBe(AVAILABLE_LEAGUES.length);
  });
});
