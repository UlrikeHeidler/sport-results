import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FootballDetailContent from './FootballDetailContent';

const away = { id: 'away-id', abbreviation: 'AWY' };
const home = { id: 'home-id', abbreviation: 'HOM' };
const game = { league: 'FBS', status: { type: 'STATUS_FINAL', state: 'post' }, homeTeam: home, awayTeam: away };

const stat = (name, displayValue) => ({ name, displayValue, label: name });

const fullData = {
  scoringPlays: [{ text: 'Rushing TD', period: { number: 1 }, awayScore: 7, homeScore: 0 }],
  drives: { previous: [{ id: 'd1', team: away, start: { text: 'AWY 25', period: { number: 1 } }, plays: [] }], current: null },
  boxscore: {
    teams: [
      { homeAway: 'away', team: away, statistics: [stat('totalYards', '300')] },
      { homeAway: 'home', team: home, statistics: [stat('totalYards', '200')] },
    ],
    players: [
      { team: away, statistics: [{ name: 'passing', labels: ['C/ATT', 'YDS'], athletes: [{ athlete: { shortName: 'A. Passer' }, stats: ['10/15', '120'] }] }] },
      { team: home, statistics: [] },
    ],
  },
};

const tabNames = (container) => [...container.querySelectorAll('[role="tab"]')].map(tab => tab.textContent);
const clickTab = (container, name) =>
  fireEvent.click([...container.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === name));

describe('football detail tabs', () => {
  it('has one tab bar: three shared tabs plus one tab per team', () => {
    const { container } = render(<FootballDetailContent game={game} data={fullData} />);
    expect(container.querySelectorAll('.detail-tabs')).toHaveLength(1);
    expect(container.querySelector('.stats-tab-toggle')).toBeNull();
    expect(tabNames(container)).toEqual(['Scoring', 'Drives', 'AWY', 'HOM', 'Team Stats']);
  });

  it('shows one panel at a time and marks the selected tab', () => {
    const { container } = render(<FootballDetailContent game={game} data={fullData} />);
    const selected = () => [...container.querySelectorAll('[role="tab"][aria-selected="true"]')].map(tab => tab.textContent);

    expect(selected()).toEqual(['Scoring']);
    expect(container.querySelector('.score-plays')).not.toBeNull();
    expect(container.querySelector('.team-stats')).toBeNull();

    clickTab(container, 'Drives');
    expect(selected()).toEqual(['Drives']);
    expect(container.querySelector('.drives-list')).not.toBeNull();
    expect(container.querySelector('.score-plays')).toBeNull();

    clickTab(container, 'Team Stats');
    expect(selected()).toEqual(['Team Stats']);
    expect(container.querySelector('.team-stats')).not.toBeNull();
    expect(container.querySelector('.drives-list')).toBeNull();

    clickTab(container, 'AWY');
    expect(selected()).toEqual(['AWY']);
    expect(container.querySelector('.football-player-stat-groups')).not.toBeNull();
    expect(container.querySelector('.team-stats')).toBeNull();
  });

  it('shows only the selected team players on each team tab, as one full-width table per stat group', () => {
    const data = structuredClone(fullData);
    data.boxscore.players[1].statistics = [{ name: 'rushing', labels: ['CAR', 'YDS'], athletes: [{ athlete: { shortName: 'H. Runner' }, stats: ['5', '40'] }] }];
    const { container } = render(<FootballDetailContent game={game} data={data} />);

    clickTab(container, 'AWY');
    expect([...container.querySelectorAll('tbody .football-player-name')].map(node => node.textContent)).toEqual(['A. Passer']);
    expect(container.querySelectorAll('.football-player-table')).toHaveLength(1);

    clickTab(container, 'HOM');
    expect([...container.querySelectorAll('tbody .football-player-name')].map(node => node.textContent)).toEqual(['H. Runner']);
  });

  it('labels the team tabs from the boxscore, falling back to the game, then to Away and Home', () => {
    const fromBoxscore = render(<FootballDetailContent game={game} data={{ boxscore: { teams: [
      { homeAway: 'home', team: { id: 'h', abbreviation: 'TLSA' } },
      { homeAway: 'away', team: { id: 'a', abbreviation: 'KENN' } },
    ] } }} />);
    expect(tabNames(fromBoxscore.container).slice(2, 4)).toEqual(['KENN', 'TLSA']);
    fromBoxscore.unmount();

    const fromGame = render(<FootballDetailContent game={game} data={{}} />);
    expect(tabNames(fromGame.container).slice(2, 4)).toEqual(['AWY', 'HOM']);
    fromGame.unmount();

    const bare = render(<FootballDetailContent game={{ league: 'FBS' }} data={null} />);
    expect(tabNames(bare.container).slice(2, 4)).toEqual(['Away', 'Home']);
  });

  it('renders a hostile or over-long abbreviation as short plain text', () => {
    const hostile = '<img src=x onerror=alert(1)>'.repeat(50);
    const { container } = render(<FootballDetailContent game={game} data={{ boxscore: { teams: [
      { homeAway: 'away', team: { id: 'a', abbreviation: hostile } },
      { homeAway: 'home', team: { id: 'h', abbreviation: 42 } },
    ] } }} />);
    const [awayLabel, homeLabel] = tabNames(container).slice(2, 4);
    expect(awayLabel.length).toBeLessThanOrEqual(8);
    expect(homeLabel).toBe('HOM'); // a non-string abbreviation is ignored in favour of the game's
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it('does not repeat the tab name as a heading inside the team stats panel', () => {
    const { container } = render(<FootballDetailContent game={game} data={fullData} />);
    clickTab(container, 'Team Stats');
    expect(container.querySelector('.detail-section-title')).toBeNull();
  });

  it.each([
    ['Team Stats', 'No team stats available'],
    ['AWY', 'No player stats available'],
    ['HOM', 'No player stats available'],
  ])('shows an empty message on the %s tab when ESPN sends no data', (tab, message) => {
    for (const data of [{}, { boxscore: null }, { boxscore: { teams: 'x', players: {} } },
      { boxscore: { teams: [null, { homeAway: 'away' }], players: [] } }, null, undefined]) {
      const { container, unmount } = render(<FootballDetailContent game={game} data={data} />);
      clickTab(container, tab);
      expect(container.querySelector('.detail-empty').textContent).toBe(message);
      unmount();
    }
  });

  it('renders hostile player names as plain text', () => {
    const data = structuredClone(fullData);
    data.boxscore.players[0].statistics[0].athletes[0].athlete.shortName = '<img src=x onerror=alert(1)>';
    const { container } = render(<FootballDetailContent game={game} data={data} />);
    clickTab(container, 'AWY');
    expect(container.querySelector('.football-player-name').textContent).toBe('<img src=x onerror=alert(1)>');
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
});
