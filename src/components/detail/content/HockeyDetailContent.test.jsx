import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HockeyDetailContent from './HockeyDetailContent';

const skaterKeys = ['goals', 'assists', 'plusMinus', 'hits', 'shotsTotal', 'timeOnIce'];
const goalieKeys = ['saves', 'shotsAgainst', 'goalsAgainst', 'savePct', 'timeOnIce'];

describe('HockeyDetailContent player stat tabs', () => {
  it('renders one team tab with goalie, defense, and offense stats', () => {
    const awayTeam = { id: 'away-id', abbreviation: 'AWY', displayName: 'Away Team' };
    const homeTeam = { id: 'home-id', abbreviation: 'HOM', displayName: 'Home Team' };
    render(
      <HockeyDetailContent
        game={{
          league: 'NHL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          awayTeam,
          homeTeam,
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          plays: [],
          boxscore: {
            teams: [
              { homeAway: 'away', team: awayTeam },
              { homeAway: 'home', team: homeTeam },
            ],
            players: [
              {
                team: awayTeam,
                statistics: [
                  {
                    name: 'forwards',
                    keys: skaterKeys,
                    athletes: [{ athlete: { id: 'f1', jersey: '17', displayName: 'Noel Forward' }, stats: ['2', '1', '3', '4', '5', '18:22'] }],
                  },
                  {
                    name: 'defenses',
                    keys: skaterKeys,
                    athletes: [{ athlete: { id: 'd1', jersey: '4', displayName: 'Drew Defense' }, stats: ['0', '2', '-1', '3', '2', '21:05'] }],
                  },
                  {
                    name: 'goalies',
                    keys: goalieKeys,
                    athletes: [{ athlete: { id: 'g1', jersey: '31', displayName: 'Gabe Goalie' }, stats: ['28', '30', '2', '.933', '60:00'] }],
                  },
                ],
              },
              { team: homeTeam, statistics: [] },
            ],
          },
        }}
      />
    );

    expect(screen.getByRole('button', { name: 'AWY' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'HOM' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'AWY' }));

    expect(screen.getByText('Goalies')).toBeInTheDocument();
    expect(screen.getByText('Defense')).toBeInTheDocument();
    expect(screen.getByText('Offense')).toBeInTheDocument();
    expect(screen.getByText('Gabe Goalie')).toBeInTheDocument();
    expect(screen.getByText('Drew Defense')).toBeInTheDocument();
    expect(screen.getByText('Noel Forward')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader', { name: 'TOI' })).toHaveLength(3);
    expect(screen.getByText('93.3%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'HOM' }));
    expect(screen.getByText('Player statistics unavailable.')).toBeInTheDocument();
  });
});

describe.each([
  ['live', 'in', 'Last 10 Events'],
  ['completed', 'post', 'Goal Positions'],
])('HockeyDetailContent shootout tracker for %s games', (_state, state, rinkTitle) => {
  it('shows each team’s results in the single-line tracker above the rink section', () => {
    const awayTeam = { id: 'ott', abbreviation: 'OTT', displayName: 'Ottawa Senators' };
    const homeTeam = { id: 'nyi', abbreviation: 'NYI', displayName: 'New York Islanders' };
    const { container } = render(
      <HockeyDetailContent
        game={{
          league: 'NHL',
          status: { type: state === 'in' ? 'STATUS_IN_PROGRESS' : 'STATUS_FINAL', state },
          awayTeam,
          homeTeam,
        }}
        data={{
          header: { competitions: [{ status: { type: { state } } }] },
          plays: [
            {
              id: 'ott-save',
              type: { text: 'Shot' },
              text: 'Drake Batherson shot saved',
              team: { id: 'ott' },
              period: { number: 5, displayValue: 'SO' },
            },
            {
              id: 'nyi-goal',
              type: { text: 'Goal' },
              text: 'Bo Horvat Goal',
              scoreValue: 1,
              scoringPlay: true,
              team: { id: 'nyi' },
              period: { number: 5, displayValue: 'SO' },
            },
            {
              id: 'nyi-miss',
              type: { text: 'Missed' },
              text: 'Simon Holmstrom missed',
              team: { id: 'nyi' },
              period: { number: 5, displayValue: 'SO' },
            },
          ],
          boxscore: { teams: [], players: [] },
        }}
      />
    );

    const tracker = screen.getByRole('group', { name: 'Shootout results' });
    expect(tracker).toHaveTextContent('Shootout');
    expect(tracker).toHaveTextContent('OTT✕0/1');
    expect(tracker).toHaveTextContent('NYI✓✕1/2');
    expect(tracker.compareDocumentPosition(screen.getByText(rinkTitle)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('.shootout-attempt')).toHaveLength(3);
    expect(container.querySelector('.shootout-tracker')).toHaveStyle({ flexWrap: 'nowrap' });
  });
});

describe('HockeyDetailContent goals tab', () => {
  it('shows the latest goal first and the opening goal last', () => {
    const awayTeam = { id: 'away-id', abbreviation: 'AWY', displayName: 'Away Team' };
    const homeTeam = { id: 'home-id', abbreviation: 'HOM', displayName: 'Home Team' };
    const { container } = render(
      <HockeyDetailContent
        game={{
          league: 'NHL',
          status: { type: 'STATUS_FINAL', state: 'post' },
          awayTeam,
          homeTeam,
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'post' } } }] },
          plays: [
            { id: 'goal-1', scoringPlay: true, type: { text: 'Goal' }, text: 'Opening goal', period: { number: 1 } },
            { id: 'goal-2', scoringPlay: true, type: { text: 'Goal' }, text: 'Second goal', period: { number: 2 } },
            { id: 'goal-3', scoringPlay: true, type: { text: 'Goal' }, text: 'Latest goal', period: { number: 3 } },
          ],
          boxscore: { teams: [], players: [] },
        }}
      />
    );

    expect([...container.querySelectorAll('.hockey-play-desc')].map(node => node.textContent))
      .toEqual(['Latest goal', 'Second goal', 'Opening goal']);
  });
});