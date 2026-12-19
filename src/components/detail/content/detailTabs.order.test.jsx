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
  { homeAway: 'away', team: away, statistics: [] },
  { homeAway: 'home', team: home, statistics: [] },
];
const tabLabels = (container) =>
  [...container.querySelectorAll('[role="tab"], button.hockey-tab')].map(tab => tab.textContent.trim());

describe('detail tab order and labels', () => {
  it('football: Scoring, Drives, AWY, HOM, Team Stats', () => {
    const { container } = render(
      <FootballDetailContent game={final} data={{
        header,
        boxscore: { teams: boxTeams, players: [
          { team: away, statistics: [{ name: 'passing', labels: ['YDS'], athletes: [{ athlete: { shortName: 'A' }, stats: ['1'] }] }] },
          { team: home, statistics: [{ name: 'passing', labels: ['YDS'], athletes: [{ athlete: { shortName: 'B' }, stats: ['2'] }] }] },
        ] },
      }} />
    );
    expect(tabLabels(container)).toEqual(['Scoring', 'Drives', 'AWY', 'HOM', 'Team Stats']);
  });

  it('hockey: Play by Play, Goals, AWY, HOM, Team Stats', () => {
    const skaters = { name: 'forwards', keys: ['goals'], athletes: [{ athlete: { id: 'x', displayName: 'X' }, stats: ['1'] }] };
    const { container } = render(
      <HockeyDetailContent game={final} data={{
        header, plays: [],
        boxscore: { teams: boxTeams, players: [
          { team: away, statistics: [skaters] },
          { team: home, statistics: [skaters] },
        ] },
      }} />
    );
    expect(tabLabels(container)).toEqual(['Play by Play', 'Goals', 'AWY', 'HOM', 'Team Stats']);
  });

  it('basketball: Play by Play, Scoring, AWY, HOM, Team Stats', () => {
    const { container } = render(
      <BasketballDetailContent game={final} data={{ header, plays: [], boxscore: { teams: boxTeams } }} />
    );
    expect(tabLabels(container)).toEqual(['Play by Play', 'Scoring', 'AWY', 'HOM', 'Team Stats']);
  });

  it('soccer: Commentary, AWY, HOM, Team Stats', () => {
    const { container } = render(
      <SoccerDetailContent game={final} data={{
        header,
        boxscore: { teams: boxTeams },
        rosters: [{ team: away, roster: [] }, { team: home, roster: [] }],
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
      <BasketballDetailContent game={{ ...final, awayTeam: evil }} data={{ header, plays: [], boxscore: { teams: boxTeams } }} />
    );
    expect(container.querySelector('img[src="x"], img[onerror]')).toBeNull();
    expect(tabLabels(container)).toContain('<img src=x onerror=alert(1)>');
  });
});
