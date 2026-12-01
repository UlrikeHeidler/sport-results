import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useGameFiltering } from '../useGameFiltering';

const makeGame = (id, statusType, { seriesCompleted, offset = 0 } = {}) => ({
  id,
  league: 'MLS',
  homeTeam: { id: `h-${id}`, name: 'Home', abbreviation: 'HM', score: 0 },
  awayTeam: { id: `a-${id}`, name: 'Away', abbreviation: 'AW', score: 0 },
  status: { type: statusType, completed: statusType === 'STATUS_FINAL' },
  series: seriesCompleted === undefined ? null : { summary: 'x', completed: seriesCompleted },
  date: new Date(Date.now() + offset * 60_000),
});

const sorted = games =>
  renderHook(() => useGameFiltering({
    games: { MLS: games },
    selectedLeagues: ['MLS'],
    hiddenTeams: [],
    pinnedIds: null,
  })).result.current.filteredGames.map(game => game.id);

describe('useGameFiltering unneeded series games', () => {
  it('sorts a not-needed Game 3 after everything else, including finished games', () => {
    const order = sorted([
      makeGame('unneeded', 'STATUS_SCHEDULED', { seriesCompleted: true, offset: 1 }),
      makeGame('final', 'STATUS_FINAL', { seriesCompleted: true, offset: 2 }),
      makeGame('needed', 'STATUS_SCHEDULED', { seriesCompleted: false, offset: 300 }),
      makeGame('live', 'STATUS_IN_PROGRESS', { seriesCompleted: false, offset: 400 }),
    ]);

    expect(order).toEqual(['live', 'needed', 'final', 'unneeded']);
  });

  it('treats a canceled game of a decided series the same way', () => {
    const order = sorted([
      makeGame('canceled', 'STATUS_CANCELED', { seriesCompleted: true, offset: 0 }),
      makeGame('final', 'STATUS_FINAL', { offset: 5 }),
    ]);

    expect(order).toEqual(['final', 'canceled']);
  });
});
