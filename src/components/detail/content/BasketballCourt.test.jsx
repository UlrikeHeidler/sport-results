import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BasketballCourt } from './BasketballCourt';

describe('BasketballCourt', () => {
  const game = {
    homeTeam: { id: 'home', abbreviation: 'HOM', logo: '/home.png' },
    awayTeam: { id: 'away', abbreviation: 'AWY', logo: '/away.png' }
  };

  it('removes court labels and shows made shots as same-size solid markers', () => {
    const plays = [
      {
        id: 'made',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 2,
        coordinate: { x: 25, y: 70 },
        type: { text: 'Jump Shot' }
      },
      {
        id: 'missed',
        team: { id: 'away' },
        shootingPlay: true,
        scoringPlay: false,
        coordinate: { x: 25, y: 20 },
        type: { text: 'Jump Shot' }
      }
    ];
    const { container } = render(<BasketballCourt plays={plays} game={game} isLive />);

    expect(container.querySelector('.bball-court-overlay text')).toBeNull();

    const madeMarker = container.querySelector('.made-shot-marker');
    expect(madeMarker.querySelector('image')).toBeNull();
    expect(madeMarker.querySelector('circle').getAttribute('r')).toBe('9');
    expect(madeMarker.querySelector('circle').getAttribute('fill')).toBe('#3182ce');
    expect(container.querySelector('.bball-court-legend circle').getAttribute('fill')).toBe('#3182ce');

    const missedMarker = container.querySelector('.missed-shot-marker');
    expect(missedMarker.querySelector('line').getAttribute('x1')).toBe('-5');
    expect(missedMarker.querySelector('line').getAttribute('stroke-width')).toBe('2');
  });
});
