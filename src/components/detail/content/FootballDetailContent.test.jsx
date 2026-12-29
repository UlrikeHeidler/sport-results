import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  default as FootballDetailContent,
  getFootballLastPlay,
  getDriveFieldPosition,
  isHomeTeamPossession,
  yardsToFieldPosition
} from './FootballDetailContent';

describe('getFootballLastPlay', () => {
  it('prefers the most recent play from the current drive', () => {
    const activePlay = { text: 'Current drive play' };
    const data = {
      drives: {
        current: { plays: [activePlay] },
        previous: [{ plays: [{ text: 'Completed drive play' }] }]
      },
      scoringPlays: [{ text: 'Earlier scoring play' }]
    };

    expect(getFootballLastPlay(data)).toBe(activePlay);
  });

  it('falls back to the latest completed-drive play and then scoring play', () => {
    const completedPlay = { text: 'Completed drive play' };
    expect(getFootballLastPlay({
      drives: { previous: [{ plays: [completedPlay] }] },
      scoringPlays: [{ text: 'Scoring play' }]
    })).toBe(completedPlay);

    const scoringPlay = { text: 'Scoring play' };
    expect(getFootballLastPlay({ scoringPlays: [scoringPlay] })).toBe(scoringPlay);
  });
});

describe('football scoring and drive lists', () => {
  const game = {
    league: 'NFL',
    status: { type: 'STATUS_FINAL', completed: true },
    homeTeam: { id: 'home-id', abbreviation: 'HOM' },
    awayTeam: { id: 'away-id', abbreviation: 'AWY' }
  };

  it('shows scoring plays newest first', () => {
    const { container } = render(
      <FootballDetailContent
        game={game}
        data={{
          scoringPlays: [
            { text: 'First score', period: { number: 1 } },
            { text: 'Second score', period: { number: 2 } },
            { text: 'Latest score', period: { number: 3 } }
          ]}
        }
      />
    );

    fireEvent.click([...container.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === 'Scoring'));
    expect([...container.querySelectorAll('.score-play-text')].map(node => node.textContent))
      .toEqual(['Latest score', 'Second score', 'First score']);
  });

  it('shows a current drive only once when it is also in previous drives', () => {
    const currentDrive = {
      id: 'drive-2',
      team: { id: 'home-id', abbreviation: 'HOM' },
      start: { text: 'Current drive start', period: { number: 2 } },
      plays: []
    };
    const { container } = render(
      <FootballDetailContent
        game={game}
        data={{
          drives: {
            previous: [
              {
                id: 'drive-1',
                team: { id: 'away-id', abbreviation: 'AWY' },
                start: { text: 'Previous drive start', period: { number: 1 } },
                plays: []
              },
              { ...currentDrive }
            ],
            current: currentDrive
          }
        }}
      />
    );

    fireEvent.click([...container.querySelectorAll('.detail-tab')]
      .find(tab => tab.textContent === 'Drives'));

    expect(container.querySelectorAll('.drive-row')).toHaveLength(2);
    expect([...container.querySelectorAll('.drive-start')].map(node => node.textContent))
      .toEqual(['Current drive start', 'Previous drive start']);
  });
});

describe('football drive orientation', () => {
  it('uses possession identity to identify the home drive', () => {
    expect(isHomeTeamPossession({ id: 'home-id' }, { id: 'home-id' })).toBe(true);
    expect(isHomeTeamPossession({ abbreviation: 'HOM' }, { abbreviation: 'hom' })).toBe(true);
    expect(isHomeTeamPossession({ id: 'away-id', abbreviation: 'AWY' }, { id: 'home-id', abbreviation: 'HOM' })).toBe(false);
  });

  it('keeps home drives moving right-to-left and away drives left-to-right, including losses', () => {
    const homeGain = [yardsToFieldPosition(70, true), yardsToFieldPosition(60, true)];
    const homeLoss = [yardsToFieldPosition(60, true), yardsToFieldPosition(70, true)];
    const awayGain = [yardsToFieldPosition(70, false), yardsToFieldPosition(60, false)];
    const awayLoss = [yardsToFieldPosition(60, false), yardsToFieldPosition(70, false)];

    expect(homeGain[1]).toBeLessThan(homeGain[0]);
    expect(homeLoss[1]).toBeGreaterThan(homeLoss[0]);
    expect(awayGain[1]).toBeGreaterThan(awayGain[0]);
    expect(awayLoss[1]).toBeLessThan(awayLoss[0]);
  });

  it('renders a negative latest play red and bounds only the latest play', () => {
    const plays = [
      { start: { yardsToEndzone: 80 }, end: { yardsToEndzone: 70 }, statYardage: 10, type: { text: 'Rush' } },
      { start: { yardsToEndzone: 70 }, end: { yardsToEndzone: 75 }, statYardage: -5, type: { text: 'Sack' } },
      { start: { yardsToEndzone: 75 }, end: { yardsToEndzone: 70 }, statYardage: 5, type: { text: 'Penalty' }, text: 'PENALTY 5 yards' },
      { start: { yardsToEndzone: 70 }, end: { yardsToEndzone: 75 }, statYardage: -5, type: { text: 'Sack' } }
    ];
    const homeTeam = { id: 'home-id', abbreviation: 'HOM' };
    const awayTeam = { id: 'away-id', abbreviation: 'AWY' };
    const { container } = render(
      <FootballDetailContent
        game={{
          league: 'NFL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          homeTeam,
          awayTeam
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'away', team: awayTeam },
            { homeAway: 'home', team: homeTeam }
          ] },
          drives: { current: {
            team: homeTeam,
            start: { yardsToEndzone: 80 },
            plays
          } }
        }}
      />
    );

    const whiteDriveLine = container.querySelector('.drive-play-line');
    const redLastPlayLine = container.querySelector('.last-play-line');
    expect(whiteDriveLine.getAttribute('stroke')).toBe('white');
    expect(whiteDriveLine.getAttribute('stroke-width')).toBe('10');
    expect(whiteDriveLine.getAttribute('stroke-linecap')).toBe('butt');
    expect(whiteDriveLine.getAttribute('x1')).toBe('90');
    expect(whiteDriveLine.getAttribute('x2')).toBe('80');
    expect(redLastPlayLine.getAttribute('stroke')).toBe('#ef4444');
    expect(redLastPlayLine.getAttribute('x1')).toBe('80');
    expect(redLastPlayLine.getAttribute('x2')).toBe('85');
    expect(container.querySelectorAll('.last-play-boundary')).toHaveLength(2);
    expect(container.querySelector('.drive-legend')).toBeNull();
  });

  it('keeps end zones neutral so logos stay visible, and rejects hostile team colors', () => {
    const homeTeam = { id: 'home-id', abbreviation: 'HOM', color: '"><script>alert(1)</script>' };
    const awayTeam = { id: 'away-id', abbreviation: 'AWY', color: '003594' };
    const { container } = render(
      <FootballDetailContent
        game={{ league: 'NFL', status: { type: 'STATUS_IN_PROGRESS', state: 'in' }, homeTeam, awayTeam }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'away', team: awayTeam },
            { homeAway: 'home', team: homeTeam }
          ] },
          drives: { current: { team: awayTeam, start: { yardsToEndzone: 80 }, plays: [
            { start: { yardsToEndzone: 80 }, end: { yardsToEndzone: 70 }, statYardage: 10, type: { text: 'Rush' } }
          ] } }
        }}
      />
    );

    const fills = [...container.querySelectorAll('.drive-field-svg rect')].map(r => r.getAttribute('fill'));
    // Neutral base in both end zones; the team color is never the opaque end zone fill.
    expect(fills.filter(f => f === '#1a1a1a')).toHaveLength(2);
    expect(fills).toContain('#003594');
    // Hostile color falls back to a safe hex instead of reaching the DOM.
    expect(fills.every(f => /^#[0-9a-fA-F]{6}$/.test(f))).toBe(true);
    expect(container.innerHTML).not.toContain('<script>');
  });

  it('draws a distinct line between the boundaries for a positive latest play', () => {
    const homeTeam = { id: 'home-id', abbreviation: 'HOM' };
    const awayTeam = { id: 'away-id', abbreviation: 'AWY' };
    const { container } = render(
      <FootballDetailContent
        game={{
          league: 'NFL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          homeTeam,
          awayTeam
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'away', team: awayTeam },
            { homeAway: 'home', team: homeTeam }
          ] },
          drives: { current: {
            team: homeTeam,
            start: { yardsToEndzone: 80 },
            plays: [{
              start: { yardsToEndzone: 80 },
              end: { yardsToEndzone: 70 },
              statYardage: 10,
              type: { text: 'Rush' }
            }]
          } }
        }}
      />
    );

    const lastPlayLine = container.querySelector('.last-play-line');
    expect(lastPlayLine).not.toBeNull();
    expect(lastPlayLine.getAttribute('stroke')).toBe('white');
    expect(lastPlayLine.getAttribute('stroke-linecap')).toBe('butt');
    expect(lastPlayLine.getAttribute('x1')).toBe('90');
    expect(lastPlayLine.getAttribute('x2')).toBe('80');
  });

  it('colors the cumulative drive red when net progress is negative', () => {
    const homeTeam = { id: 'home-id', abbreviation: 'HOM' };
    const awayTeam = { id: 'away-id', abbreviation: 'AWY' };
    const { container } = render(
      <FootballDetailContent
        game={{
          league: 'NFL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          homeTeam,
          awayTeam
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'away', team: awayTeam },
            { homeAway: 'home', team: homeTeam }
          ] },
          drives: { current: {
            team: homeTeam,
            start: { yardsToEndzone: 80 },
            plays: [
              { start: { yardsToEndzone: 80 }, end: { yardsToEndzone: 90 }, statYardage: -10, type: { text: 'Sack' } },
              { start: { yardsToEndzone: 90 }, end: { yardsToEndzone: 88 }, statYardage: 2, type: { text: 'Rush' } }
            ]
          } }
        }}
      />
    );

    const driveLine = container.querySelector('.drive-play-line');
    const lastPlayLine = container.querySelector('.last-play-line');
    expect(driveLine.getAttribute('stroke')).toBe('#ef4444');
    expect(driveLine.getAttribute('x1')).toBe('90');
    expect(driveLine.getAttribute('x2')).toBe('100');
    expect(lastPlayLine.getAttribute('stroke')).toBe('white');
    expect(lastPlayLine.getAttribute('x1')).toBe('100');
    expect(lastPlayLine.getAttribute('x2')).toBe('98');
  });

  it('draws a turnover recovery at the recovering team field position', () => {
    const homeTeam = { id: 'home-id', abbreviation: 'MIA' };
    const awayTeam = { id: 'away-id', abbreviation: 'NYJ' };
    const { container } = render(
      <FootballDetailContent
        game={{
          league: 'NFL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          homeTeam,
          awayTeam
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'away', team: awayTeam },
            { homeAway: 'home', team: homeTeam }
          ] },
          drives: { current: {
            team: awayTeam,
            start: { yardsToEndzone: 62, team: { id: 'away-id' } },
            plays: [{
              start: { yardsToEndzone: 62, team: { id: 'away-id' } },
              end: { yardsToEndzone: 76, team: { id: 'home-id' } },
              statYardage: 38,
              type: { text: 'Fumble Recovery (Opponent)' }
            }]
          } }
        }}
      />
    );

    const driveLine = container.querySelector('.drive-play-line');
    const lastPlayLine = container.querySelector('.last-play-line');
    expect(driveLine.getAttribute('x1')).toBe('48');
    expect(driveLine.getAttribute('x2')).toBe('48');
    expect(lastPlayLine.getAttribute('x1')).toBe('48');
    expect(lastPlayLine.getAttribute('x2')).toBe('86');
  });

  it('uses the scoreboard situation while ESPN still reports the prior drive', () => {
    const homeTeam = { id: 'mia', abbreviation: 'MIA', logo: '/mia.png' };
    const awayTeam = { id: 'nyj', abbreviation: 'NYJ', logo: '/nyj.png' };
    const { container } = render(
      <FootballDetailContent
        game={{
          league: 'NFL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          homeTeam,
          awayTeam,
          situation: {
            down: 1,
            distance: 10,
            yardLine: 74,
            possessionWhich: 'away',
            downDistanceText: '1st & 10 at NYJ 26'
          }
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'home', team: homeTeam },
            { homeAway: 'away', team: awayTeam }
          ] },
          drives: { current: {
            team: homeTeam,
            start: { yardsToEndzone: 76 },
            offensivePlays: 3,
            yards: 9,
            plays: [{ type: { text: 'Pass Reception' } }]
          } }
        }}
      />
    );

    expect(container.querySelector('.current-drive-label').textContent).toBe('Current Possession');
    expect(container.querySelector('.current-drive-situation').textContent).toBe('1st & 10 at NYJ 26');
    expect(container.querySelector('.current-drive-stats')).toBeNull();
    expect(container.querySelector('.drive-play-line').getAttribute('x1')).toBe('36');
    expect(container.querySelector('.drive-play-line').getAttribute('x2')).toBe('36');
  });

  it('keeps timeout events from drawing a false play to the end zone', () => {
    const homeTeam = { id: 'home-id', abbreviation: 'HOM' };
    const awayTeam = { id: 'away-id', abbreviation: 'MIA' };
    const { container } = render(
      <FootballDetailContent
        game={{
          league: 'NFL',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
          homeTeam,
          awayTeam
        }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: [
            { homeAway: 'away', team: awayTeam },
            { homeAway: 'home', team: homeTeam }
          ] },
          drives: { current: {
            team: awayTeam,
            start: { text: 'MIA 21' },
            plays: [
              { start: { yardsToEndzone: 17 }, end: { yardsToEndzone: 62 }, statYardage: 11, type: { text: 'Rush' } },
              { start: { yardsToEndzone: 0 }, end: { yardsToEndzone: 62 }, type: { text: 'Official Timeout' } }
            ]
          } }
        }}
      />
    );

    expect(container.querySelector('.drive-play-line').getAttribute('x2')).toBe('93');
    expect(container.querySelector('.last-play-line').getAttribute('x1')).toBe('93');
    expect(container.querySelector('.last-play-line').getAttribute('x2')).toBe('48');
    expect(container.querySelectorAll('.last-play-boundary')).toHaveLength(2);
  });

  it('prefers offense-relative coordinates and understands own/opponent field labels', () => {
    const home = { id: 'home-id', abbreviation: 'HOM' };
    const away = { id: 'away-id', abbreviation: 'AWY' };
    const homeDrive = { id: 'home-id', abbreviation: 'HOM' };
    const awayDrive = { id: 'away-id', abbreviation: 'AWY' };

    expect(getDriveFieldPosition({ yardsToEndzone: 30, yardLine: 30, team: { id: 'home-id' } }, true, homeDrive, home, away)).toBe(30);
    expect(getDriveFieldPosition({ text: 'Own 20' }, true, homeDrive, home, away)).toBe(80);
    expect(getDriveFieldPosition({ text: 'Opponent 20' }, true, homeDrive, home, away)).toBe(20);
    expect(getDriveFieldPosition({ text: 'Own 20' }, false, awayDrive, home, away)).toBe(20);
    expect(getDriveFieldPosition({ text: 'Opponent 20' }, false, awayDrive, home, away)).toBe(80);
  });

  it('maps a turnover recovery using the recovering team at the play end', () => {
    const home = { id: 'home-id', abbreviation: 'MIA' };
    const away = { id: 'away-id', abbreviation: 'NYJ' };
    const awayDrive = { id: 'away-id', abbreviation: 'NYJ' };

    expect(getDriveFieldPosition(
      { yardsToEndzone: 76, team: { id: 'home-id' } },
      false,
      awayDrive,
      home,
      away
    )).toBe(76);
  });
});