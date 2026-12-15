import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import BaseGameTile from './BaseGameTile';
import BaseballGameTile from './BaseballGameTile';
import BasketballGameTile from './BasketballGameTile';
import HockeyGameTile from './HockeyGameTile';
import SoccerGameTile from './SoccerGameTile';

const makeGame = (league, statusType, extra = {}) => ({
  id: `${league}-1`,
  league,
  date: new Date('2026-12-15T20:00:00Z'),
  venue: 'Arena',
  homeTeam: { id: 'h', name: 'Home', abbreviation: 'HOM', score: '0', record: null },
  awayTeam: { id: 'a', name: 'Away', abbreviation: 'AWY', score: '0', record: null },
  status: { type: statusType, completed: statusType === 'STATUS_FINAL', displayClock: '5:00', period: 1 },
  situation: null,
  ...extra,
});

const scores = container => [...container.querySelectorAll('.team-score')].map(el => el.textContent.trim());

describe.each([
  ['base tile', BaseGameTile, 'nfl'],
  ['baseball tile', BaseballGameTile, 'mlb'],
  ['basketball tile', BasketballGameTile, 'nba'],
  ['hockey tile', HockeyGameTile, 'nhl'],
  ['soccer tile', SoccerGameTile, 'mls'],
])('%s score display', (_name, Tile, league) => {
  it('shows a dash for both teams before the game starts', () => {
    const { container } = render(<Tile game={makeGame(league, 'STATUS_SCHEDULED')} colorCoding={false} />);
    expect(scores(container)).toEqual(['-', '-']);
  });

  it('shows the real score once the game is under way, including 0', () => {
    const game = makeGame(league, 'STATUS_IN_PROGRESS');
    game.homeTeam.score = '3';
    const { container } = render(<Tile game={game} colorCoding={false} />);
    expect(scores(container)).toEqual(['0', '3']);
  });

  it('has no leftover score-change animation class', () => {
    const game = makeGame(league, 'STATUS_IN_PROGRESS');
    const { container, rerender } = render(<Tile game={game} colorCoding={false} />);
    const next = { ...game, homeTeam: { ...game.homeTeam, score: '2' } };
    rerender(<Tile game={next} colorCoding={false} />);
    expect(container.querySelector('.score-changed, .score-highlight')).toBeNull();
  });
});
