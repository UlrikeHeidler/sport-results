import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BaseballDetailContent from './BaseballDetailContent';

describe('BaseballDetailContent live play-by-play', () => {
  it('shows the batter from the start-batter event before the at-bat result', () => {
    render(
      <BaseballDetailContent
        game={{
          id: 'baseball-game',
          league: 'mlb',
          status: { type: 'STATUS_IN_PROGRESS' },
        }}
        data={{
          plays: [
            { id: 'inning-2', period: { number: 2 }, type: { text: 'Start Inning' }, text: 'Top of the 2nd inning' },
            { id: 'start-at-bat', period: { number: 2 }, type: { text: 'Start Batter/Pitcher' }, text: 'Drew Rasmussen pitches to William Contreras' },
            { id: 'pitch-1', period: { number: 2 }, type: { text: 'Strike Looking' }, text: 'Pitch 1 : Strike 1 Looking' },
          ],
          boxscore: { teams: [], players: [] },
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Play-by-Play' }));

    expect(screen.getByText('William Contreras')).toBeInTheDocument();
    expect(screen.getByTitle('Pitch 1 : Strike 1 Looking')).toBeInTheDocument();
  });
});
