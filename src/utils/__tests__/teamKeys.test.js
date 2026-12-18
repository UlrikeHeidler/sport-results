import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useGameFiltering } from '../../hooks/useGameFiltering';
import { extractTeams, isFavoriteGame } from '../../services/gameUtils';
import { sanitizeSettings } from '../storage';
import { getSharedScope, getTeamKey, normalizeTeamKey, normalizeTeamKeys } from '../teamKeys';

const BAYERN = { id: '132', name: 'Bayern Munich', abbreviation: 'BAY' };
const OTHER = { id: '999', name: 'Somebody Else', abbreviation: 'SBE' };
const DUKE = { id: '150', name: 'Duke Blue Devils', abbreviation: 'DUKE' };

const game = (league, home, away = OTHER, id = `${league}-${home.id}`) => ({
  id,
  league,
  homeTeam: home,
  awayTeam: away,
  date: new Date(),
  status: { type: 'STATUS_SCHEDULED' },
});

describe('team keys across competitions', () => {
  it.each(['BUNDESLIGA1', 'BUNDESLIGA2', 'DFB_POKAL', 'UCL', 'FIFA_WORLD', 'MLS', 'ucl'])(
    'treats Bayern in %s as the same team', (league) => {
      expect(getTeamKey(league, '132')).toBe('soccer132');
    });

  it.each(['FIFA_WORLD', 'UEFA_NATIONS', 'WCQ_UEFA', 'UEFA_EURO', 'uefa_nations'])(
    'treats Germany (481) in %s as the same national team', (league) => {
      expect(getTeamKey(league, '481')).toBe('soccer481');
    });

  it('keeps the women\x27s World Cup apart: its national teams have their own ids', () => {
    expect(getTeamKey('FIFA_WWC', '2756')).toBe('fifa_wwc2756');
    expect(getSharedScope('FIFA_WWC')).toBeUndefined();
    expect(getTeamKey('FIFA_WWC', '481')).not.toBe(getTeamKey('FIFA_WORLD', '481'));
  });

  it('keeps FBS and FCS together as college football', () => {
    expect(getTeamKey('FBS', '150')).toBe('cfb150');
    expect(getTeamKey('FCS', '150')).toBe('cfb150');
  });

  it('keeps men\'s and women\'s college basketball apart, even though ESPN reuses the school id', () => {
    expect(getTeamKey('NCAAM', '150')).toBe('ncaam150');
    expect(getTeamKey('NCAAW', '150')).toBe('ncaaw150');
    expect(getTeamKey('NCAAM', '150')).not.toBe(getTeamKey('NCAAW', '150'));
  });

  it('does not mix different sports that happen to reuse an id', () => {
    const keys = ['NBA', 'NHL', 'NFL', 'MLB', 'NCAAM', 'FBS', 'BUNDESLIGA1'].map(league => getTeamKey(league, '5'));
    expect(new Set(keys).size).toBe(keys.length); // same id, different league -> different keys
    expect(getSharedScope('NBA')).toBeUndefined();
  });

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', '', null, undefined, 42, {}])(
    'resolves hostile or missing league %j without touching Object.prototype', (league) => {
      expect(getSharedScope(league)).toBeUndefined();
      expect(typeof getTeamKey(league, '1')).toBe('string');
    });
});

describe('normalizeTeamKey (keys saved by older versions)', () => {
  it.each([
    ['ucl132', 'soccer132'],
    ['bundesliga1132', 'soccer132'],
    ['bundesliga2131', 'soccer131'],
    ['dfb_pokal124', 'soccer124'],
    ['fifa_world481', 'soccer481'],
    ['uefa_nations481', 'soccer481'],
    ['wcq_uefa481', 'soccer481'],
    ['uefa_euro481', 'soccer481'],
    ['mls183', 'soccer183'],
    ['UCL132', 'soccer132'],
    ['fbs150', 'cfb150'],
    ['fcs2', 'cfb2'],
  ])('%s -> %s', (stored, expected) => {
    expect(normalizeTeamKey(stored)).toBe(expected);
  });

  it.each(['nba5', 'ncaam150', 'ncaaw150', 'nhl7', 'bl3123', 'del2123', 'del2123456', 'fifa_wwc2756'])(
    'leaves league-specific key %s untouched', (key) => {
      expect(normalizeTeamKey(key)).toBe(key);
    });

  it('is idempotent and merges the same club saved under several competitions', () => {
    expect(normalizeTeamKey(normalizeTeamKey('ucl132'))).toBe('soccer132');
    expect(normalizeTeamKeys(['ucl132', 'bundesliga1132', 'dfb_pokal132', 'nba5'])).toEqual(['soccer132', 'nba5']);
  });

  it.each([null, undefined, 5, {}, 'plain', 'ucl', ''])('tolerates odd stored value %j', (value) => {
    expect(() => normalizeTeamKey(value)).not.toThrow();
    expect(normalizeTeamKeys(value)).toEqual([]);
  });
});

describe('extractTeams merges one club across competitions', () => {
  const data = {
    bundesliga1: [game('BUNDESLIGA1', BAYERN)],
    ucl: [game('UCL', BAYERN)],
    dfb_pokal: [game('DFB_POKAL', BAYERN)],
    nba: [game('NBA', { id: '5', name: 'Bulls', abbreviation: 'CHI' })],
  };

  it('lists Bayern once, with every competition it appears in', () => {
    const teams = extractTeams(data);
    const bayern = teams.filter(team => team.name === 'Bayern Munich');
    expect(bayern).toHaveLength(1);
    expect(bayern[0]).toMatchObject({ id: 'soccer132', league: 'BUNDESLIGA1, DFB_POKAL, UCL' });
  });

  it('keeps single-league teams exactly as before', () => {
    expect(extractTeams(data).find(team => team.name === 'Bulls'))
      .toEqual({ id: 'nba5', name: 'Bulls', abbreviation: 'CHI', league: 'NBA' });
  });

  it('lists a men\'s and a women\'s college team separately', () => {
    const teams = extractTeams({ ncaam: [game('NCAAM', DUKE)], ncaaw: [game('NCAAW', DUKE)] });
    // Duke and the (shared-id) opponent each appear once per league, never merged across leagues.
    expect(teams.map(team => team.id).sort()).toEqual(['ncaam150', 'ncaam999', 'ncaaw150', 'ncaaw999']);
    expect(teams.filter(team => team.name === 'Duke Blue Devils').map(team => team.league).sort()).toEqual(['NCAAM', 'NCAAW']);
  });
});

describe('favorites and hidden teams apply in every competition', () => {
  it.each(['BUNDESLIGA1', 'UCL', 'DFB_POKAL'])('a Bayern favorite stars the %s game', (league) => {
    expect(isFavoriteGame(game(league, BAYERN), ['soccer132'])).toBe(true);
  });

  it('still honors favorites saved by older versions', () => {
    expect(isFavoriteGame(game('DFB_POKAL', BAYERN), ['ucl132'])).toBe(true);
    expect(isFavoriteGame(game('BUNDESLIGA1', BAYERN), ['bundesliga1132'])).toBe(true);
  });

  it('does not star a different club that shares no key', () => {
    expect(isFavoriteGame(game('UCL', OTHER), ['soccer132'])).toBe(false);
  });

  it('keeps the men\'s / women\'s distinction for favorites', () => {
    expect(isFavoriteGame(game('NCAAM', DUKE), ['ncaam150'])).toBe(true);
    expect(isFavoriteGame(game('NCAAW', DUKE), ['ncaam150'])).toBe(false);
    expect(isFavoriteGame(game('NCAAM', DUKE), ['ncaaw150'])).toBe(false);
  });

  const visibleIds = (games, hiddenTeams, selectedLeagues) => renderHook(() => useGameFiltering({
    games, selectedLeagues, hiddenTeams, selectedDate: undefined,
  })).result.current.filteredGames.map(item => item.id);

  it('hiding Bayern hides it in every soccer competition but not other games', () => {
    const games = {
      bundesliga1: [game('BUNDESLIGA1', BAYERN, OTHER, 'liga')],
      ucl: [game('UCL', BAYERN, OTHER, 'ucl')],
      dfb_pokal: [game('DFB_POKAL', OTHER, { id: '1', name: 'X', abbreviation: 'X' }, 'pokal-other')],
    };
    expect(visibleIds(games, ['soccer132'], ['bundesliga1', 'ucl', 'dfb_pokal'])).toEqual(['pokal-other']);
  });

  it('hiding a men\'s college team leaves the women\'s team visible', () => {
    const games = {
      ncaam: [game('NCAAM', DUKE, OTHER, 'men')],
      ncaaw: [game('NCAAW', DUKE, OTHER, 'women')],
    };
    expect(visibleIds(games, ['ncaam150'], ['ncaam', 'ncaaw'])).toEqual(['women']);
  });
});

describe('saved settings are migrated safely', () => {
  it('converts saved hidden and favorite teams and merges duplicates', () => {
    const clean = sanitizeSettings({
      hiddenTeams: ['ucl132', 'bundesliga1132', 'nba5'],
      favoriteTeams: ['dfb_pokal124', 'ncaaw150'],
      favoriteTeamNames: { dfb_pokal124: 'Borussia Dortmund (DFB_POKAL)' },
    });
    expect(clean.hiddenTeams).toEqual(['soccer132', 'nba5']);
    expect(clean.favoriteTeams).toEqual(['soccer124', 'ncaaw150']);
    expect(clean.favoriteTeamNames).toEqual({ soccer124: 'Borussia Dortmund (DFB_POKAL)' });
  });

  it('cannot be used to pollute Object.prototype through team names', () => {
    const hostile = JSON.parse('{"favoriteTeams":["__proto__"],"favoriteTeamNames":{"__proto__":"x","ucl1":"<img src=x onerror=alert(1)>"}}');
    const clean = sanitizeSettings(hostile);
    expect(({}).x).toBeUndefined();
    expect(Object.getPrototypeOf(clean.favoriteTeamNames)).toBe(Object.prototype);
    expect(clean.favoriteTeamNames.soccer1).toBe('<img src=x onerror=alert(1)>'); // stored as text, rendered by React
  });
});
