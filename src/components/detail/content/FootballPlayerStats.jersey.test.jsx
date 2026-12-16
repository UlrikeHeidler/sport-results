import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FootballDetailContent, { formatJerseyNumber } from './FootballDetailContent';

const away = { id: 'away-id', abbreviation: 'AWY' };
const home = { id: 'home-id', abbreviation: 'HOM' };
const game = { league: 'FBS', status: { type: 'STATUS_FINAL', state: 'post' }, homeTeam: home, awayTeam: away };

const athlete = (name, jersey) => ({ athlete: { shortName: name, ...(jersey === undefined ? {} : { jersey }) }, stats: ['1', '2'] });

const renderPlayers = (awayAthletes, homeAthletes = [], tab = 'AWY') => {
  const group = (athletes) => ({ statistics: [{ name: 'rushing', labels: ['CAR', 'YDS'], athletes }] });
  const view = render(
    <FootballDetailContent
      game={game}
      data={{ boxscore: {
        teams: [{ homeAway: 'away', team: away }, { homeAway: 'home', team: home }],
        players: [{ team: away, ...group(awayAthletes) }, { team: home, ...group(homeAthletes) }],
      } }}
    />
  );
  fireEvent.click([...view.container.querySelectorAll('[role="tab"]')].find(node => node.textContent === tab));
  return view;
};

const rows = (container) => [...container.querySelectorAll('tbody tr')].map(row => [
  row.querySelector('.football-player-num')?.textContent,
  row.querySelector('.football-player-name')?.textContent,
]);

describe('football player numbers', () => {
  it('shows each player\'s number before the name', () => {
    const awayView = renderPlayers([athlete('B. Woods III', '24'), athlete('L. Varnes', '2')], [athlete('D. Alston', '6')]);
    expect(rows(awayView.container)).toEqual([['24', 'B. Woods III'], ['2', 'L. Varnes']]);
    awayView.unmount();

    const homeView = renderPlayers([athlete('B. Woods III', '24')], [athlete('D. Alston', '6')], 'HOM');
    expect(rows(homeView.container)).toEqual([['6', 'D. Alston']]);
  });

  it('keeps a leading zero and shows 0 and 00', () => {
    const { container } = renderPlayers([athlete('A', '0'), athlete('B', '00'), athlete('C', '07')]);
    expect(rows(container).map(([number]) => number)).toEqual(['0', '00', '07']);
  });

  it('puts the number column first, headed "#", with the player name after it', () => {
    const { container } = renderPlayers([athlete('A', '5')]);
    const headers = [...container.querySelectorAll('thead th')].map(node => node.textContent);
    expect(headers.slice(0, 2)).toEqual(['#', 'Player']);
    expect([...container.querySelector('tbody tr').children].slice(0, 2).map(node => node.className))
      .toEqual(['football-player-num', 'football-player-name']);
  });

  it('leaves the slot empty, and still shows the name, when the number is missing or not a number', () => {
    const hostile = ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', '1'.repeat(10000), '12345', '-3', '1.5', '#7', '', '   ', null, {}, [], true, NaN];
    const { container } = renderPlayers([athlete('No Number'), ...hostile.map((value, i) => athlete(`P${i}`, value))]);
    const result = rows(container);
    expect(result[0]).toEqual(['', 'No Number']);
    for (const [number, name] of result) {
      expect(number).toBe('');
      expect(name).toBeTruthy();
    }
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
});

describe('formatJerseyNumber', () => {
  it.each([['7', '7'], [' 12 ', '12'], [9, '9'], ['100', '100']])('accepts %j', (input, expected) => {
    expect(formatJerseyNumber(input)).toBe(expected);
  });

  it.each([undefined, null, '', 'x', '1000', '-1', '1e3', '\n', NaN, Infinity, -4, 1.5, {}, []])('rejects %j', (input) => {
    expect(formatJerseyNumber(input)).toBe('');
  });
});
