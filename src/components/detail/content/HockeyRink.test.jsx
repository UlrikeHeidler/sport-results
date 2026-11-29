import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HockeyRink } from './HockeyRink';

describe('HockeyRink marker positioning', () => {
  it('maps positive ESPN y coordinates toward the top of the rink', () => {
    const plays = [
      {
        id: 'north',
        type: { text: 'Shot on Goal' },
        coordinate: { x: 0, y: 20 },
      },
      {
        id: 'south',
        type: { text: 'Shot on Goal' },
        coordinate: { x: 0, y: -20 },
      },
    ];
    const { container } = render(<HockeyRink plays={plays} isLive />);
    const [northMarker, southMarker] = container.querySelectorAll(
      '.hockey-rink-overlay circle:not([fill="transparent"])'
    );
    const northY = Number(northMarker.getAttribute('cy'));
    const southY = Number(southMarker.getAttribute('cy'));

    expect(northY).toBeLessThan(100);
    expect(southY).toBeGreaterThan(100);
    expect(northY + southY).toBeCloseTo(200);
  });
});
