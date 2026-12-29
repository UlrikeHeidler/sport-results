import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useGameFiltering } from '../useGameFiltering';

const makeGame = (id, statusType, dateOffset = 0) => ({
  id,
  league: 'MLB',
  homeTeam: { id: `h-${id}`, name: 'Home', abbreviation: 'HM', score: 0 },
  awayTeam: { id: `a-${id}`, name: 'Away', abbreviation: 'AW', score: 0 },
  status: {
    type: statusType,
    completed: statusType === 'STATUS_FINAL',
    displayClock: '',
    period: 1
  },
  date: new Date(Date.now() + dateOffset * 60_000)
});

const liveGame  = (id, offset = 0) => makeGame(id, 'STATUS_IN_PROGRESS', offset);
const finalGame = (id, offset = 0) => makeGame(id, 'STATUS_FINAL', offset);
const schedGame = (id, offset = 0) => makeGame(id, 'STATUS_SCHEDULED', offset);

const render = (games, selectedLeagues = ['MLB'], hiddenTeams = [], pinnedIds = null) =>
  renderHook(() => useGameFiltering({ games, selectedLeagues, hiddenTeams, pinnedIds })).result.current;

// ─── category ordering ────────────────────────────────────────────────────────

describe('useGameFiltering — sort order', () => {
  it('puts live games before scheduled, scheduled before final', () => {
    const games = { MLB: [finalGame('f'), schedGame('s'), liveGame('l')] };
    const { filteredGames } = render(games);
    const types = filteredGames.map(g => g.status.type);
    expect(types.indexOf('STATUS_IN_PROGRESS')).toBeLessThan(types.indexOf('STATUS_SCHEDULED'));
    expect(types.indexOf('STATUS_SCHEDULED')).toBeLessThan(types.indexOf('STATUS_FINAL'));
  });

  it('sorts by start time within the same category', () => {
    const games = { MLB: [schedGame('late', 60), schedGame('early', 0)] };
    const { filteredGames } = render(games);
    expect(filteredGames[0].id).toBe('early');
    expect(filteredGames[1].id).toBe('late');
  });
});

// ─── pinned games ─────────────────────────────────────────────────────────────

describe('useGameFiltering — pinned games', () => {
  it('sorts a pinned final game above live and scheduled games', () => {
    const games = { MLB: [liveGame('live'), schedGame('sched'), finalGame('fin')] };
    const pinned = new Set(['MLB-fin']);
    const { filteredGames } = render(games, ['MLB'], [], pinned);
    expect(filteredGames[0].id).toBe('fin');
  });

  it('pins multiple games, preserving their relative time order', () => {
    const games = { MLB: [schedGame('b', 60), schedGame('a', 0)] };
    const pinned = new Set(['MLB-a', 'MLB-b']);
    const { filteredGames } = render(games, ['MLB'], [], pinned);
    expect(filteredGames[0].id).toBe('a');
    expect(filteredGames[1].id).toBe('b');
  });

  it('un-pinned games fall back to their natural position', () => {
    const games = { MLB: [finalGame('fin'), liveGame('live')] };
    const { filteredGames } = render(games, ['MLB'], [], new Set());
    expect(filteredGames[0].id).toBe('live');
  });
});

// ─── league filtering ─────────────────────────────────────────────────────────

describe('useGameFiltering — league filtering', () => {
  it('excludes games from leagues not in selectedLeagues', () => {
    const games = { MLB: [liveGame('m')], NFL: [liveGame('n')] };
    const { filteredGames } = render(games, ['MLB']);
    expect(filteredGames.every(g => g.league === 'MLB')).toBe(true);
  });

  it('returns empty array when no leagues selected', () => {
    const games = { MLB: [liveGame('m')] };
    const { filteredGames } = render(games, []);
    expect(filteredGames).toHaveLength(0);
  });

  it('does not duplicate games when selected leagues contain repeated entries', () => {
    const games = { MLB: [liveGame('m'), liveGame('m')] };
    const { filteredGames } = render(games, ['MLB', 'MLB', 'MLB']);
    expect(filteredGames.map(game => game.id)).toEqual(['m']);
  });

  it('does not hide games from the selected date as yesterday results', () => {
    const yesterday = finalGame('selected-final');
    yesterday.date = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yesterdayDate = `${yesterday.date.getFullYear()}-${String(yesterday.date.getMonth() + 1).padStart(2, '0')}-${String(yesterday.date.getDate()).padStart(2, '0')}`;
    const { filteredGames } = renderHook(() => useGameFiltering({
      games: { MLB: [yesterday] },
      selectedLeagues: ['MLB'],
      hiddenTeams: [],
      showYesterdayResults: false,
      selectedDate: yesterdayDate
    })).result.current;

    expect(filteredGames.map(game => game.id)).toEqual(['selected-final']);
  });

  it('excludes games from today when a past calendar date is selected', () => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const selectedDate = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    const games = {
      BL3: [
        {
          ...schedGame('past-game'),
          league: 'BL3',
          date: new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate(), 15),
        },
        {
          ...schedGame('today-game'),
          league: 'BL3',
          date: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 15),
        },
      ],
    };

    const { filteredGames } = renderHook(() => useGameFiltering({
      games,
      selectedLeagues: ['BL3'],
      hiddenTeams: [],
      selectedDate,
    })).result.current;

    expect(filteredGames.map(game => game.id)).toEqual(['past-game']);
  });
});

// ─── ranked-only filtering ────────────────────────────────────────────────────

describe('useGameFiltering — ranked-only filters', () => {
  const rankedGame = (id, league, homeRanking = null, awayRanking = null) => ({
    ...schedGame(id),
    league: league.toUpperCase(),
    homeTeam: { id: `h-${id}`, ranking: homeRanking },
    awayTeam: { id: `a-${id}`, ranking: awayRanking }
  });

  it('filters FBS and FCS together when college football ranked-only is enabled', () => {
    const games = {
      fbs: [rankedGame('fbs-ranked', 'fbs', 12), rankedGame('fbs-unranked', 'fbs')],
      fcs: [rankedGame('fcs-ranked', 'fcs', null, '3'), rankedGame('fcs-unranked', 'fcs')]
    };
    const { filteredGames } = renderHook(() => useGameFiltering({
      games,
      selectedLeagues: ['fbs', 'fcs'],
      hiddenTeams: [],
      rankedOnlyFilters: { collegeFootball: true }
    })).result.current;

    expect(filteredGames.map(game => game.id).sort()).toEqual(['fbs-ranked', 'fcs-ranked']);
  });

  it('keeps NCAAM and NCAAW filters independent from college football', () => {
    const games = {
      fbs: [rankedGame('fbs-unranked', 'fbs')],
      ncaam: [rankedGame('mens-ranked', 'ncaam', 8), rankedGame('mens-unranked', 'ncaam')],
      ncaaw: [rankedGame('womens-ranked', 'ncaaw', 5), rankedGame('womens-unranked', 'ncaaw')]
    };
    const { filteredGames } = renderHook(() => useGameFiltering({
      games,
      selectedLeagues: ['fbs', 'ncaam', 'ncaaw'],
      hiddenTeams: [],
      rankedOnlyFilters: { collegeFootball: true, ncaam: true, ncaaw: false }
    })).result.current;

    expect(filteredGames.map(game => game.id).sort()).toEqual([
      'mens-ranked',
      'womens-ranked',
      'womens-unranked'
    ]);
  });

  it('accepts only integer rankings from 1 through 25', () => {
    const games = {
      ncaam: [
        rankedGame('rank-1', 'ncaam', 1),
        rankedGame('rank-25', 'ncaam', '25'),
        rankedGame('rank-0', 'ncaam', 0),
        rankedGame('rank-26', 'ncaam', 26),
        rankedGame('rank-decimal', 'ncaam', 2.5)
      ]
    };
    const { filteredGames } = renderHook(() => useGameFiltering({
      games,
      selectedLeagues: ['ncaam'],
      hiddenTeams: [],
      rankedOnlyFilters: { ncaam: true }
    })).result.current;

    expect(filteredGames.map(game => game.id).sort()).toEqual(['rank-1', 'rank-25']);
  });
});

// ─── hidden teams ─────────────────────────────────────────────────────────────

describe('useGameFiltering — hidden teams', () => {
  it('hides games where the home team is in hiddenTeams', () => {
    const games = { MLB: [liveGame('g1')] };
    const { filteredGames } = render(games, ['MLB'], ['MLBh-g1']);
    expect(filteredGames).toHaveLength(0);
  });

  it('hides games where the away team is in hiddenTeams', () => {
    const games = { MLB: [liveGame('g2')] };
    const { filteredGames } = render(games, ['MLB'], ['MLBa-g2']);
    expect(filteredGames).toHaveLength(0);
  });

  it('keeps games where neither team is hidden', () => {
    const games = { MLB: [liveGame('g3')] };
    const { filteredGames } = render(games, ['MLB'], ['MLBh-other']);
    expect(filteredGames).toHaveLength(1);
  });
});

// ─── liveGamesCount ───────────────────────────────────────────────────────────

describe('useGameFiltering — liveGamesCount', () => {
  it('counts only live games across all loaded leagues', () => {
    const games = { MLB: [liveGame('l1'), liveGame('l2'), finalGame('f1')] };
    const { liveGamesCount } = render(games);
    expect(liveGamesCount).toBe(2);
  });

  it('returns 0 when no games are live', () => {
    const games = { MLB: [finalGame('f'), schedGame('s')] };
    const { liveGamesCount } = render(games);
    expect(liveGamesCount).toBe(0);
  });
});
