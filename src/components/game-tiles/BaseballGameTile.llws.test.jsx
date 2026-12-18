import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GameTileFactory from './GameTileFactory';
import BaseballDetailContent from '../detail/content/BaseballDetailContent';
import { normalizeScoreboard } from '../../services/normalizeScoreboard';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

// What ESPN sends for a Little League game: no innings list, no situation, hits and errors only.
const littleLeagueScoreboard = (overrides = {}) => ({
  leagues: [{ season: { year: 2026 } }],
  events: [{
    id: '401896844',
    date: '2026-08-29T16:30Z',
    season: { year: 2026, type: 3, slug: 'post-season' },
    competitions: [{
      status: { type: { name: 'STATUS_FINAL', state: 'post', completed: true }, period: 6 },
      notes: [{ type: 'event', headline: 'Little League Baseball World Series - International Championship' }],
      broadcast: 'ABC',
      broadcasts: [{ market: 'national', names: ['ABC'] }],
      competitors: [
        {
          id: '1201', homeAway: 'home', winner: true, score: '4', hits: 4, errors: 0, records: [{ type: 'total', summary: '4-0' }],
          team: { id: '1201', displayName: 'Willemstad CUW', abbreviation: 'CUW', logo: 'https://a.espncdn.com/cuw.png' },
        },
        {
          id: '1042', homeAway: 'away', winner: false, score: '0', hits: 2, errors: 4, records: [{ type: 'total', summary: '5-2' }],
          team: { id: '1042', displayName: 'Tokyo JPN', abbreviation: 'JPN', logo: 'https://a.espncdn.com/jpn.png' },
        },
      ],
      ...overrides,
    }],
  }],
});

describe('Little League World Series games', () => {
  it('normalizes into a baseball game of league LLWS with the data ESPN sends', () => {
    const [game] = normalizeScoreboard(littleLeagueScoreboard(), 'llws');
    expect(game).toMatchObject({
      id: '401896844',
      league: 'LLWS',
      seasonYear: 2026,
      broadcast: 'ABC',
      status: { completed: true },
      homeTeam: { id: '1201', abbreviation: 'CUW', score: '4', winner: true, record: '4-0' },
      awayTeam: { id: '1042', abbreviation: 'JPN', score: '0', winner: false, record: '5-2' },
    });
  });

  it('is shown with the baseball tile, without innings or a situation', () => {
    const [game] = normalizeScoreboard(littleLeagueScoreboard(), 'llws');
    const { container } = render(<GameTileFactory game={game} index={0} />);
    expect(container.querySelector('.baseball-info, .game-tile, .game')).not.toBeNull();
    expect(screen.getByText('CUW')).toBeInTheDocument();
    expect(screen.getByText('JPN')).toBeInTheDocument();
  });

  it('survives a game with no score, hits or errors yet', () => {
    const scheduled = littleLeagueScoreboard({
      status: { type: { name: 'STATUS_SCHEDULED', state: 'pre', completed: false }, period: 0 },
      competitors: [
        { id: '1', homeAway: 'home', team: { id: '1', displayName: 'Home XX', abbreviation: 'HXX' } },
        { id: '2', homeAway: 'away', team: { id: '2', displayName: 'Away YY', abbreviation: 'AYY' } },
      ],
    });
    const [game] = normalizeScoreboard(scheduled, 'llws');
    expect(() => render(<GameTileFactory game={game} index={0} />)).not.toThrow();
  });

  it('renders hostile team names and broadcasters as plain text', () => {
    const hostile = '<img src=x onerror=alert(1)>"><script>alert(1)</script>';
    const board = littleLeagueScoreboard({ broadcast: hostile });
    board.events[0].competitions[0].competitors[0].team.displayName = hostile;
    const [game] = normalizeScoreboard(board, 'llws');
    const { container } = render(<GameTileFactory game={game} index={0} />);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });
});

describe('Little League World Series game detail', () => {
  const game = { id: '401896844', league: 'llws', status: { type: 'STATUS_FINAL', completed: true } };

  it.each([
    ['a summary without plays (ESPN has none for these games)', { boxscore: { players: [], teams: [] }, plays: [] }],
    ['a summary with only a boxscore', { boxscore: {} }],
    ['an empty summary', {}],
    ['no summary at all', undefined],
    ['null plays and a non-list boxscore', { plays: null, boxscore: { players: 'x', teams: 7 } }],
    ['plays that are an object', { plays: { a: 1 }, boxscore: { players: [], teams: [] } }],
    ['plays that are a string', { plays: 'x', boxscore: { players: [], teams: [] } }],
    ['plays that are a number', { plays: 7 }],
    ['null and non-object entries in plays', { plays: [null, undefined, 7, 'x', { text: 'ok', period: { number: 1 } }] }],
  ])('does not crash with %s', (_label, data) => {
    expect(() => render(<BaseballDetailContent data={data} game={game} />)).not.toThrow();
  });
});
