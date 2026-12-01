import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';
import { isUnneededSeriesGame } from '../../utils/gameHelpers';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

const game = (status, series) => ({
  id: 'g3',
  league: 'MLS',
  date: '2026-12-02T01:00:00Z',
  status,
  seasonType: { type: 13835, slug: 'western-conference-playoffs---round-one' },
  series,
  awayTeam: { id: '1', name: 'Away', abbreviation: 'AWY', score: 0, logo: '/a.png' },
  homeTeam: { id: '2', name: 'Home', abbreviation: 'HOM', score: 0, logo: '/h.png' },
});

const SCHEDULED = { type: 'STATUS_SCHEDULED', completed: false };
const LIVE = { type: 'STATUS_IN_PROGRESS', completed: false };
const FINAL = { type: 'STATUS_FINAL', completed: true };
const decided = { summary: 'DAL win series 2-0', totalCompetitions: 3, completed: true };
const open = { summary: 'Series tied 1-1', totalCompetitions: 3, completed: false };

describe('isUnneededSeriesGame', () => {
  it('is true only for a not-yet-played game of a decided series', () => {
    expect(isUnneededSeriesGame(game(SCHEDULED, decided))).toBe(true);
    expect(isUnneededSeriesGame(game({ type: 'STATUS_CANCELED', completed: false }, decided))).toBe(true);
    expect(isUnneededSeriesGame(game(SCHEDULED, open))).toBe(false);
    expect(isUnneededSeriesGame(game(LIVE, decided))).toBe(false);
    expect(isUnneededSeriesGame(game(FINAL, decided))).toBe(false);
    expect(isUnneededSeriesGame(game(SCHEDULED, null))).toBe(false);
    expect(isUnneededSeriesGame(null)).toBe(false);
  });
});

describe('BaseGameTile not-needed series game', () => {
  const renderTile = tileGame =>
    render(<BaseGameTile game={tileGame} colorCoding={false} showTeamForm={false} />).container;

  it('is dimmed and labelled NOT NEEDED', () => {
    const container = renderTile(game(SCHEDULED, decided));
    expect(container.querySelector('.game-tile')).toHaveClass('series-not-needed');
    expect(container.querySelector('.game-tile')).toHaveClass('moved-to-bottom');
    expect(container).toHaveTextContent('NOT NEEDED');
    expect(container).toHaveTextContent('DAL win series 2-0');
  });

  it('is untouched for a game that still matters', () => {
    const container = renderTile(game(SCHEDULED, open));
    expect(container.querySelector('.game-tile')).not.toHaveClass('series-not-needed');
    expect(container).not.toHaveTextContent('NOT NEEDED');
  });

  it('is untouched once the game has been played', () => {
    const container = renderTile(game(FINAL, decided));
    expect(container.querySelector('.game-tile')).not.toHaveClass('series-not-needed');
    expect(container).not.toHaveTextContent('NOT NEEDED');
  });
});
