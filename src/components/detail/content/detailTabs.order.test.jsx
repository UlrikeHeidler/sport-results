import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FootballDetailContent from './FootballDetailContent';
import HockeyDetailContent from './HockeyDetailContent';
import BasketballDetailContent from './BasketballDetailContent';
import SoccerDetailContent from './SoccerDetailContent';

// Every sport orders its tabs the same way: [sport specific tabs], away team, home team, Team Stats.
// The team tabs carry only the team abbreviation (no "Box Score" prefix).
const away = { id: 'away-id', abbreviation: 'AWY', displayName: 'Away Team', shortDisplayName: 'Away' };
const home = { id: 'home-id', abbreviation: 'HOM', displayName: 'Home Team', shortDisplayName: 'Home' };
const final = { league: 'X', status: { type: 'STATUS_FINAL', state: 'post' }, awayTeam: away, homeTeam: home };
const header = { competitions: [{ status: { type: { state: 'post' } } }] };
const boxTeams = [
  { homeAway: 'away', team: away, statistics: [{ name: 'totalRebounds', displayValue: '5' }] },
  { homeAway: 'home', team: home, statistics: [{ name: 'totalRebounds', displayValue: '6' }] },
];
const players = [
  { team: away, statistics: [{ name: 'passing', keys: ['points'], athletes: [{ athlete: { id: 'a', shortName: 'A' }, stats: ['1'] }] }] },
  { team: home, statistics: [{ name: 'passing', keys: ['points'], athletes: [{ athlete: { id: 'h', shortName: 'H' }, stats: ['2'] }] }] },
];
const tabLabels = (container) =>
  [...container.querySelectorAll('[role="tab"], button.hockey-tab')].map(tab => tab.textContent.trim());

describe('detail tab order and labels', () => {
  it.each([
    ['football', () => <FootballDetailContent game={{ ...final, league: 'nfl', status: { type: 'STATUS_SCHEDULED', state: 'pre' } }} data={{
      header: { competitions: [{ status: { type: { state: 'pre' } } }] },
      boxscore: { teams: [
        { homeAway: 'away', team: away, statistics: [{ name: 'totalYards', displayValue: '400' }] },
        { homeAway: 'home', team: home, statistics: [{ name: 'totalYards', displayValue: '390' }] },
      ] },
    }} />],
    ['basketball', () => <BasketballDetailContent game={{ ...final, league: 'nba', status: { type: 'STATUS_SCHEDULED', state: 'pre' } }} data={{
      header: { competitions: [{ status: { type: { state: 'pre' } } }] },
      boxscore: { teams: boxTeams },
    }} />],
    ['soccer', () => <SoccerDetailContent game={{ ...final, league: 'mls', status: { type: 'STATUS_SCHEDULED', state: 'pre' } }} data={{
      header: { competitions: [{ status: { type: { state: 'pre' } } }] },
      boxscore: { teams: [
        { homeAway: 'away', team: away, statistics: [{ name: 'totalShots', displayValue: '8' }] },
        { homeAway: 'home', team: home, statistics: [{ name: 'totalShots', displayValue: '5' }] },
      ] },
    }} />],
  ])('does not show %s season stats under the in-game Team Stats tab before kickoff', (_sport, createView) => {
    const { container } = render(createView());
    expect(tabLabels(container)).not.toContain('Team Stats');
  });

  it('football: Scoring, Drives, AWY, HOM, Team Stats', () => {
    const { container } = render(
      <FootballDetailContent game={final} data={{
        header,
        scoringPlays: [{ text: 'Touchdown' }],
        drives: { previous: [{ id: 'drive-1', plays: [{ text: 'Rush for 5 yards' }] }] },
        boxscore: { teams: boxTeams, players },
      }} />
    );
    expect(tabLabels(container)).toEqual(['Scoring', 'Drives', 'AWY', 'HOM', 'Team Stats']);
  });

  it('hockey: Play by Play, Goals, AWY, HOM, Team Stats', () => {
    const skaters = { name: 'forwards', keys: ['goals'], athletes: [{ athlete: { id: 'x', displayName: 'X' }, stats: ['1'] }] };
    const { container } = render(
      <HockeyDetailContent game={final} data={{
        header,
        plays: [{ id: 'goal-1', text: 'Goal', scoringPlay: true, coordinate: { x: 10, y: 5 } }],
        boxscore: { teams: [
          { homeAway: 'away', team: away, statistics: [{ name: 'hits', displayValue: '10' }] },
          { homeAway: 'home', team: home, statistics: [{ name: 'hits', displayValue: '12' }] },
        ], players: [
          { team: away, statistics: [skaters] },
          { team: home, statistics: [skaters] },
        ] },
      }} />
    );
    expect(tabLabels(container)).toEqual(['Play by Play', 'Goals', 'AWY', 'HOM', 'Team Stats']);
  });

  it('basketball: Play by Play, Scoring, AWY, HOM, Team Stats', () => {
    const { container } = render(
      <BasketballDetailContent game={final} data={{
        header,
        plays: [{ id: 'shot-1', text: 'Made shot', scoringPlay: true, scoreValue: 2, coordinate: { x: 10, y: 20 } }],
        boxscore: { teams: boxTeams, players: [
          { team: away, statistics: [{ keys: ['points'], athletes: [{ athlete: { id: 'a' }, stats: ['1'] }] }] },
          { team: home, statistics: [{ keys: ['points'], athletes: [{ athlete: { id: 'h' }, stats: ['2'] }] }] },
        ] },
      }} />
    );
    expect(tabLabels(container)).toEqual(['Play by Play', 'Scoring', 'AWY', 'HOM', 'Team Stats']);
  });

  it('soccer: Commentary, AWY, HOM, Team Stats', () => {
    const { container } = render(
      <SoccerDetailContent game={final} data={{
        header,
        commentary: [{ text: 'Kickoff' }],
        boxscore: { teams: [
          { homeAway: 'away', team: away, statistics: [{ name: 'totalShots', displayValue: '4' }] },
          { homeAway: 'home', team: home, statistics: [{ name: 'totalShots', displayValue: '5' }] },
        ] },
        rosters: [{ team: away, roster: [{ athlete: { displayName: 'Away Player' }, starter: true }] }, { team: home, roster: [{ athlete: { displayName: 'Home Player' }, starter: true }] }],
      }} />
    );
    expect(tabLabels(container)).toEqual(['Commentary', 'AWY', 'HOM', 'Team Stats']);
  });

  it.each([
    ['basketball', () => render(<BasketballDetailContent game={final} data={{ header, plays: [], boxscore: { teams: boxTeams } }} />)],
    ['hockey', () => render(<HockeyDetailContent game={final} data={{ header, plays: [], boxscore: { teams: boxTeams, players: [] } }} />)],
  ])('%s never prefixes a team tab with "Box Score"', (_sport, renderSport) => {
    const { container } = renderSport();
    expect(tabLabels(container).filter(label => /box score/i.test(label))).toEqual([]);
  });

  it('shows a hostile team abbreviation as plain text in the tab', () => {
    const evil = { ...away, abbreviation: '<img src=x onerror=alert(1)>' };
    const { container } = render(
      <BasketballDetailContent game={{ ...final, awayTeam: evil }} data={{ header, plays: [], boxscore: { teams: boxTeams, players: [
        { team: evil, statistics: [{ keys: ['points'], athletes: [{ athlete: { id: 'a' }, stats: ['1'] }] }] },
        { team: home, statistics: [{ keys: ['points'], athletes: [{ athlete: { id: 'h' }, stats: ['2'] }] }] },
      ] } }} />
    );
    expect(container.querySelector('img[src="x"], img[onerror]')).toBeNull();
    expect(tabLabels(container)).toContain('<img src=x onerror=alert(1)>');
  });
});
