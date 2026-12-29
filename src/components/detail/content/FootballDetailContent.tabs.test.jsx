import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FootballDetailContent from './FootballDetailContent';

const away = { id: 'away-id', abbreviation: 'AWY' };
const home = { id: 'home-id', abbreviation: 'HOM' };
const game = { league: 'FBS', status: { type: 'STATUS_FINAL', state: 'post' }, homeTeam: home, awayTeam: away };

const stat = (name, displayValue, label = name) => ({ name, displayValue, label });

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
    expect(tabNames(container)).toEqual(['Scoring', 'Drives', 'AWY', 'Team Stats']);
  });

  it('hides empty scoring and drives tabs while retaining available team stats', () => {
    const data = {
      ...fullData,
      scoringPlays: [],
      drives: { previous: [], current: null },
    };
    const { container } = render(<FootballDetailContent game={game} data={data} />);

    expect(tabNames(container)).toEqual(['AWY', 'Team Stats']);
    clickTab(container, 'Team Stats');
    expect(container.querySelector('.team-stats')).not.toBeNull();
  });

  it('shows one panel at a time and marks the selected tab', () => {
    const { container } = render(<FootballDetailContent game={game} data={fullData} />);
    const selected = () => [...container.querySelectorAll('[role="tab"][aria-selected="true"]')].map(tab => tab.textContent);

    expect(selected()).toEqual(['Drives']);
    expect(container.querySelector('.drives-list')).not.toBeNull();
    expect(container.querySelector('.team-stats')).toBeNull();

    clickTab(container, 'Scoring');
    expect(selected()).toEqual(['Scoring']);
    expect(container.querySelector('.score-plays')).not.toBeNull();
    expect(container.querySelector('.drives-list')).toBeNull();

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

  it('shows team stats grouped with all available football boxscore stats', () => {
    const data = {
      ...fullData,
      boxscore: {
        ...fullData.boxscore,
        teams: [
          {
            homeAway: 'away',
            team: away,
            statistics: [
              stat('firstDowns', '8', '1st Downs'),
              stat('thirdDownEff', '4-6', '3rd down efficiency'),
              stat('fourthDownEff', '0-0', '4th down efficiency'),
              stat('totalYards', '141', 'Total Yards'),
              stat('netPassingYards', '59', 'Passing'),
              stat('completionAttempts', '5/6', 'Comp/Att'),
              stat('yardsPerPass', '9.8', 'Yards per pass'),
              stat('rushingYards', '82', 'Rushing'),
              stat('rushingAttempts', '19', 'Rushing Attempts'),
              stat('yardsPerRushAttempt', '4.3', 'Yards per rush'),
              stat('totalPenaltiesYards', '2-15', 'Penalties'),
              stat('turnovers', '1'),
              stat('fumblesLost', '0'),
              stat('interceptions', '1'),
              stat('possessionTime', '13:35', 'Possession'),
            ],
          },
          {
            homeAway: 'home',
            team: home,
            statistics: [
              stat('firstDowns', '6', '1st Downs'),
              stat('thirdDownEff', '1-5', '3rd down efficiency'),
              stat('fourthDownEff', '0-0', '4th down efficiency'),
              stat('totalYards', '139', 'Total Yards'),
              stat('netPassingYards', '109', 'Passing'),
              stat('completionAttempts', '10/15', 'Comp/Att'),
              stat('yardsPerPass', '7.3', 'Yards per pass'),
              stat('rushingYards', '30', 'Rushing'),
              stat('rushingAttempts', '9', 'Rushing Attempts'),
              stat('yardsPerRushAttempt', '3.3', 'Yards per rush'),
              stat('totalPenaltiesYards', '3-27', 'Penalties'),
              stat('turnovers', '0'),
              stat('fumblesLost', '0'),
              stat('interceptions', '0'),
              stat('possessionTime', '11:55', 'Possession'),
            ],
          },
        ],
      },
    };
    const { container } = render(<FootballDetailContent game={game} data={data} />);
    clickTab(container, 'Team Stats');

    expect([...container.querySelectorAll('.team-stats-group-title')].map(node => node.textContent))
      .toEqual([
        'Scoring & yardage',
        'Passing',
        'Rushing',
        'Downs & conversions',
        'Ball control & discipline',
      ]);
    expect([...container.querySelectorAll('.stat-row-label')].map(node => node.textContent).filter(Boolean))
      .toEqual([
        'Total Yards',
        '1st Downs',
        'Passing',
        'Comp/Att',
        'Yards per pass',
        'Rushing',
        'Rushing Attempts',
        'Yards per rush',
        '3rd down efficiency',
        '4th down efficiency',
        'Possession',
        'turnovers',
        'fumblesLost',
        'interceptions',
        'Penalties',
      ]);
    expect(container.querySelectorAll('.stat-bar-wrap')).toHaveLength(15);

    const bars = [...container.querySelectorAll('.stat-bar-wrap')];
    expect(Number.parseFloat(bars[3].querySelector('.stat-bar-away').style.width)).toBeCloseTo(55.56, 1);
    expect(Number.parseFloat(bars[8].querySelector('.stat-bar-away').style.width)).toBeCloseTo(76.92, 1);
    expect(Number.parseFloat(bars[10].querySelector('.stat-bar-away').style.width)).toBeCloseTo(53.26, 1);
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

  it('shows the expanded player stats and special-teams groups when available', () => {
    const labelsAndValues = {
      passing: [['C/ATT', '10/20'], ['YDS', '180'], ['AVG', '9.0'], ['TD', '2'], ['INT', '1'], ['SACKS', '2-12'], ['QBR', '64.2'], ['RTG', '98.5']],
      rushing: [['CAR', '8'], ['YDS', '44'], ['AVG', '5.5'], ['TD', '1'], ['LONG', '19']],
      receiving: [['REC', '5'], ['TGTS', '7'], ['YDS', '61'], ['AVG', '12.2'], ['TD', '1'], ['LONG', '24']],
      defensive: [['TOT', '8'], ['SOLO', '6'], ['SACKS', '1'], ['TFL', '2'], ['PD', '1'], ['QB HUR', '3'], ['TD', '0']],
      fumbles: [['FUM', '1'], ['LOST', '0'], ['REC', '1']],
      interceptions: [['INT', '1'], ['YDS', '12'], ['TD', '0']],
      kickReturns: [['NO', '2'], ['YDS', '45'], ['AVG', '22.5'], ['LONG', '29'], ['TD', '0']],
      puntReturns: [['NO', '1'], ['YDS', '8'], ['AVG', '8.0'], ['LONG', '8'], ['TD', '0']],
      kicking: [['FG', '2/2'], ['PCT', '100.0'], ['LONG', '42'], ['XP', '3/3'], ['PTS', '9']],
      punting: [['NO', '3'], ['YDS', '130'], ['AVG', '43.3'], ['TB', '0'], ['In 20', '2'], ['LONG', '51']],
    };
    const statistics = Object.entries(labelsAndValues).map(([name, entries]) => ({
      name,
      labels: entries.map(([label]) => label),
      athletes: [{
        athlete: { id: `${name}-player`, shortName: `${name} player`, jersey: '12' },
        stats: entries.map(([, value]) => value),
      }],
    }));
    const data = {
      ...fullData,
      boxscore: {
        ...fullData.boxscore,
        players: [
          { team: away, statistics },
          { team: home, statistics: [{ name: 'fumbles', labels: ['FUM', 'LOST', 'REC'], athletes: [] }] },
        ],
      },
    };
    const { container } = render(<FootballDetailContent game={game} data={data} />);

    clickTab(container, 'AWY');
    expect([...container.querySelectorAll('.football-player-stat-title')].map(title => title.textContent))
      .toEqual([
        'Passing',
        'Rushing',
        'Receiving',
        'Defense',
        'Fumbles',
        'Interceptions',
        'Kick Returns',
        'Punt Returns',
        'Kicking',
        'Punting',
      ]);
    expect([...container.querySelectorAll('.football-player-stat-group')].map(section => (
      [...section.querySelectorAll('thead th')].map(header => header.textContent)
    ))).toEqual([
      ['#', 'Player', 'C/ATT', 'YDS', 'AVG', 'TD', 'INT', 'SACKS', 'QBR', 'RTG'],
      ['#', 'Player', 'CAR', 'YDS', 'AVG', 'TD', 'LONG'],
      ['#', 'Player', 'REC', 'TGTS', 'YDS', 'AVG', 'TD', 'LONG'],
      ['#', 'Player', 'TOT', 'SOLO', 'SACKS', 'TFL', 'PD', 'QB HUR', 'TD'],
      ['#', 'Player', 'FUM', 'LOST', 'REC'],
      ['#', 'Player', 'INT', 'YDS', 'TD'],
      ['#', 'Player', 'NO', 'YDS', 'AVG', 'LONG', 'TD'],
      ['#', 'Player', 'NO', 'YDS', 'AVG', 'LONG', 'TD'],
      ['#', 'Player', 'FG', 'PCT', 'LONG', 'XP', 'PTS'],
      ['#', 'Player', 'NO', 'YDS', 'AVG', 'TB', 'In 20', 'LONG'],
    ]);
    const passingTable = container.querySelector('.football-player-table');
    expect(passingTable.style.minWidth).toBe('calc(42rem)');
    expect(passingTable.querySelector('.football-player-number-column')).not.toBeNull();
    expect(passingTable.querySelector('.football-player-name-column')).not.toBeNull();
    expect(passingTable.querySelectorAll('col')).toHaveLength(10);

    expect(container.querySelector('[role="tab"]')?.textContent).not.toBe('HOM');
  });

  it('labels the team tabs from the boxscore, falling back to the game, then to Away and Home', () => {
    const fromBoxscore = render(<FootballDetailContent game={game} data={{ boxscore: { teams: [
      { homeAway: 'home', team: { id: 'h', abbreviation: 'TLSA' } },
      { homeAway: 'away', team: { id: 'a', abbreviation: 'KENN' } },
    ], players: [
      { team: { id: 'a' }, statistics: [{ name: 'passing', athletes: [{}] }] },
      { team: { id: 'h' }, statistics: [{ name: 'passing', athletes: [{}] }] },
    ] } }} />);
    expect(tabNames(fromBoxscore.container).slice(0, 2)).toEqual(['KENN', 'TLSA']);
    fromBoxscore.unmount();

    const fromGame = render(<FootballDetailContent game={game} data={{ boxscore: { players: [
      { team: { id: away.id }, statistics: [{ name: 'passing', athletes: [{}] }] },
      { team: { id: home.id }, statistics: [{ name: 'passing', athletes: [{}] }] },
    ] } }} />);
    expect(tabNames(fromGame.container).slice(0, 2)).toEqual(['AWY', 'HOM']);
    fromGame.unmount();

    const bare = render(<FootballDetailContent game={{ league: 'FBS' }} data={null} />);
    expect(tabNames(bare.container)).toEqual([]);
  });

  it('renders a hostile or over-long abbreviation as short plain text', () => {
    const hostile = '<img src=x onerror=alert(1)>'.repeat(50);
    const { container } = render(<FootballDetailContent game={game} data={{ boxscore: { teams: [
      { homeAway: 'away', team: { id: 'a', abbreviation: hostile } },
      { homeAway: 'home', team: { id: 'h', abbreviation: 42 } },
    ], players: [
      { team: { id: 'a' }, statistics: [{ name: 'passing', athletes: [{}] }] },
      { team: { id: 'h' }, statistics: [{ name: 'passing', athletes: [{}] }] },
    ] } }} />);
    const [awayLabel, homeLabel] = tabNames(container).slice(0, 2);
    expect(awayLabel.length).toBeLessThanOrEqual(8);
    expect(homeLabel).toBe('HOM'); // a non-string abbreviation is ignored in favour of the game's
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it('does not repeat the tab name as a heading inside the team stats panel', () => {
    const { container } = render(<FootballDetailContent game={game} data={fullData} />);
    clickTab(container, 'Team Stats');
    expect(container.querySelector('.detail-section-title')).toBeNull();
  });

  it('shows location and weather above the team stats for outdoor games', () => {
    const { container } = render(<FootballDetailContent
      game={{ ...game, indoor: false }}
      data={{
        ...fullData,
        gameInfo: {
          venue: {
            fullName: 'Amon G. Carter Stadium',
            address: { city: 'Fort Worth', state: 'TX' },
          },
          weather: { temperature: 82, conditionId: 'Clear', gust: 12, precipitation: 0 },
        },
      }}
    />);
    clickTab(container, 'Team Stats');

    expect(container.querySelector('.football-game-conditions').textContent).toBe(
      'Location: Amon G. Carter Stadium, Fort Worth, TX. Weather: 82°F, Clear, gusts 12 mph, precipitation 0%.',
    );
    expect(container.querySelector('.football-game-conditions').compareDocumentPosition(
      container.querySelector('.team-stats'),
    ) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the location but hides weather for indoor games', () => {
    const { container } = render(<FootballDetailContent
      game={{ ...game, indoor: true }}
      data={{
        ...fullData,
        gameInfo: {
          venue: { fullName: 'Caesars Superdome', address: { city: 'New Orleans', state: 'LA' } },
          weather: { temperature: 67, conditionId: 'Cloudy' },
        },
      }}
    />);
    clickTab(container, 'Team Stats');

    expect(container.querySelector('.football-game-conditions').textContent)
      .toBe('Location: Caesars Superdome, New Orleans, LA.');
  });

  it('shows available weather only when the venue is explicitly marked outdoor', () => {
    const data = { ...fullData, gameInfo: { weather: { temperature: 67, conditionId: 'Cloudy' } } };
    const indoorUnknown = render(<FootballDetailContent game={game} data={data} />);
    clickTab(indoorUnknown.container, 'Team Stats');
    expect(indoorUnknown.container.querySelector('.football-game-conditions')).toBeNull();
    indoorUnknown.unmount();

    const outdoorWithoutLocation = render(<FootballDetailContent game={{ ...game, indoor: false }} data={data} />);
    clickTab(outdoorWithoutLocation.container, 'Team Stats');
    expect(outdoorWithoutLocation.container.querySelector('.football-game-conditions').textContent)
      .toBe('Weather: 67°F, Cloudy.');
  });

  it.each(['Team Stats', 'AWY', 'HOM'])('hides the %s tab when ESPN sends no data', tab => {
    for (const data of [{}, { boxscore: null }, { boxscore: { teams: 'x', players: {} } },
      { boxscore: { teams: [null, { homeAway: 'away' }], players: [] } }, null, undefined]) {
      const { container, unmount } = render(<FootballDetailContent game={game} data={data} />);
      expect(tabNames(container)).not.toContain(tab);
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
