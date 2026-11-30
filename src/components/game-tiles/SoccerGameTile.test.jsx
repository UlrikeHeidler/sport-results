import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SoccerGameTile from './SoccerGameTile';

describe('OpenLigaDB 3. Liga goal display', () => {
  it('lists normal goals and own goals under the credited team', () => {
    const game = {
      id: 'bl3-match',
      league: 'BL3',
      date: new Date('2026-10-10T20:00:00Z'),
      status: { type: 'STATUS_FINAL', completed: true },
      awayTeam: { id: '2', name: 'Away Team', abbreviation: 'Away', score: '1' },
      homeTeam: { id: '1', name: 'Home Team', abbreviation: 'Home', score: '1' },
      goals: [
        {
          minute: "12'",
          type: { text: 'Goal' },
          team: '1',
          description: 'Home Scorer',
        },
        {
          minute: "45'",
          type: { text: 'Own Goal' },
          team: '2',
          description: 'Home Defender (own goal)',
        },
      ],
    };

    const { container } = render(
      <SoccerGameTile game={game} colorCoding={false} showTeamForm={false} />
    );

    const awayScorers = container.querySelector('.scorer-col--away');
    const homeScorers = container.querySelector('.scorer-col--home');

    expect(awayScorers).toHaveTextContent('Home Defender (own goal)');
    expect(homeScorers).toHaveTextContent('Home Scorer');
    expect(screen.getAllByText(/⚽/)).toHaveLength(2);
    expect(container.querySelector('.additional-info-wrapper')).toBeInTheDocument();
  });
});
