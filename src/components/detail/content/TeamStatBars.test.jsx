import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TeamStatBars, { buildStatRow, findStat, toBarNumber } from './TeamStatBars';
import HockeyDetailContent from './HockeyDetailContent';
import BasketballDetailContent from './BasketballDetailContent';

const awayTeam = { id: 'a', abbreviation: 'AWY', displayName: 'Away' };
const homeTeam = { id: 'h', abbreviation: 'HOM', displayName: 'Home' };
const stat = (name, displayValue) => ({ name, displayValue });
const teamsOf = (awayStats, homeStats) => [
  { homeAway: 'away', team: awayTeam, statistics: awayStats },
  { homeAway: 'home', team: homeTeam, statistics: homeStats },
];
const widths = (container) => [...container.querySelectorAll('.stat-bar-away, .stat-bar-home')].map(el => el.style.width);

describe('TeamStatBars helpers', () => {
  it.each([
    ['41-90', 41], ['46', 46], ['33.3', 33.3],
    ['-5', 0], ['abc', 0], ['', 0], [null, 0], [undefined, 0], ['NaN', 0], ['Infinity', 0], [{}, 0], [[], 0],
  ])('draws %j as %j (never negative, NaN or infinite)', (input, expected) => {
    expect(toBarNumber(input)).toBe(expected);
  });

  it('splits a bar 50/50 for 0 vs 0 without dividing by zero', () => {
    expect(buildStatRow('X', '0', '0')).toMatchObject({ aPct: 0, hPct: 0 });
  });

  it('can draw the bar from another value than the shown one', () => {
    const row = buildStatRow('FG', '41-90', '36-77', '46', '47');
    expect(row.a).toBe('41-90');
    expect(row.aPct + row.hPct).toBeCloseTo(100);
    expect(row.aPct).toBeCloseTo((46 / 93) * 100);
  });

  it.each([[null], [undefined], [{}], [{ statistics: 'nope' }], [{ statistics: [null, 5, {}] }]])(
    'finds no stat on malformed team %j', (team) => {
      expect(findStat(team, 'hits')).toBeNull();
    });
});

describe('TeamStatBars', () => {
  it('renders hostile strings as text, never as markup', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const { container } = render(
      <TeamStatBars away={{ team: { abbreviation: evil } }} home={{ team: homeTeam }}
        rows={[buildStatRow(evil, evil, '"><script>alert(1)</script>')]} />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain(evil);
  });

  it('keeps bar widths within 0-100% for hostile numbers', () => {
    const { container } = render(
      <TeamStatBars away={{ team: awayTeam }} home={{ team: homeTeam }}
        rows={[buildStatRow('X', '-9999', '1e999'), buildStatRow('Y', 'x'.repeat(10000), '5')]} />
    );
    for (const width of widths(container)) {
      const n = Number.parseFloat(width);
      expect(Number.isFinite(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(100);
    }
  });
});

describe('Basketball team stats tab', () => {
  const render4 = (teams) => render(
    <BasketballDetailContent
      game={{ league: 'NBA', status: { type: 'STATUS_FINAL', state: 'post' }, awayTeam, homeTeam }}
      data={{ header: { competitions: [{ status: { type: { state: 'post' } } }] }, plays: [], boxscore: { teams } }}
    />
  );

  it('draws a bar per stat, and bases made-attempted rows on the percentage', () => {
    const { container } = render4(teamsOf(
      [stat('fieldGoalsMade-fieldGoalsAttempted', '41-90'), stat('fieldGoalPct', '50'), stat('assists', '30')],
      [stat('fieldGoalsMade-fieldGoalsAttempted', '36-77'), stat('fieldGoalPct', '50'), stat('assists', '10')],
    ));
    fireEvent.click(screen.getByRole('button', { name: 'Team Stats' }));
    expect(container.querySelectorAll('.stat-bar-wrap')).toHaveLength(3);
    // FG: 41-90 vs 36-77 is drawn from 50 vs 50, not from 41 vs 36.
    expect(widths(container).slice(0, 2)).toEqual(['50%', '50%']);
    // Assists 30 vs 10.
    expect(widths(container).slice(-2)).toEqual(['75%', '25%']);
  });

  it.each(['NBA', 'NCAAM', 'NCAAW'])('shows jersey numbers without repeating team names in %s boxscore tabs', league => {
    const { container } = render(
      <BasketballDetailContent
        game={{ league, status: { type: 'STATUS_FINAL', state: 'post' }, awayTeam, homeTeam }}
        data={{
          header: { competitions: [{ status: { type: { state: 'post' } } }] },
          plays: [],
          boxscore: {
            teams: [
              { homeAway: 'away', team: awayTeam },
              { homeAway: 'home', team: homeTeam },
            ],
            players: [
              { team: awayTeam, statistics: [{ keys: ['points'], athletes: [
                { starter: true, jersey: '12', stats: ['18'], athlete: { shortName: 'Away Player' } },
                { starter: false, jersey: 7, stats: ['5'], athlete: { shortName: 'Away Bench' } },
                { didNotPlay: true, reason: 'Injury', jersey: '3', athlete: { shortName: 'Away DNP' } },
              ] }] },
              { team: homeTeam, statistics: [{ keys: ['points'], athletes: [
                { starter: true, jersey: '24', stats: ['22'], athlete: { shortName: 'Home Player' } },
              ] }] },
            ],
          },
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'AWY' }));
    expect(container.querySelector('.bball-boxscore-teamname')).toBeNull();
    expect([...container.querySelectorAll('.bball-boxscore-table thead th')].map(node => node.textContent))
      .toEqual(['#', 'Player', 'PTS']);
    expect([...container.querySelectorAll('.bball-boxscore-table td.jersey-col')].map(node => node.textContent))
      .toEqual(['12', '7', '3']);
    expect(container.querySelector('.bball-bench-divider td').getAttribute('colspan')).toBe('3');

    fireEvent.click(screen.getByRole('button', { name: 'HOM' }));
    expect(container.querySelector('.bball-boxscore-teamname')).toBeNull();
    expect(container.querySelector('.bball-boxscore-table tbody tr .jersey-col').textContent).toBe('24');
  });

  it.each([[[]], [null], [[{ homeAway: 'away', team: awayTeam }]], [teamsOf(null, 'junk')]])(
    'does not throw on malformed team data %j', (teams) => {
      expect(() => {
        render4(teams);
      }).not.toThrow();
      expect(screen.queryByRole('button', { name: 'Team Stats' })).not.toBeInTheDocument();
    });
});

describe('Hockey team stats tab', () => {
  const renderHockey = (teams) => render(
    <HockeyDetailContent
      game={{ league: 'NHL', status: { type: 'STATUS_FINAL', state: 'post' }, awayTeam, homeTeam }}
      data={{ header: { competitions: [{ status: { type: { state: 'post' } } }] }, plays: [], boxscore: { teams, players: [] } }}
    />
  );

  it('has a Team Stats tab with bars, power play as made/chances', () => {
    const { container } = renderHockey(teamsOf(
      [stat('shotsTotal', '31'), stat('hits', '31'), stat('powerPlayGoals', '1'), stat('powerPlayOpportunities', '3'), stat('powerPlayPct', '33.3')],
      [stat('shotsTotal', '36'), stat('hits', '29'), stat('powerPlayGoals', '0'), stat('powerPlayOpportunities', '2'), stat('powerPlayPct', '0')],
    ));
    fireEvent.click(screen.getByRole('button', { name: 'Team Stats' }));
    expect(screen.getByText('Shots on Goal')).toBeInTheDocument();
    expect(screen.getByText('Power Play')).toBeInTheDocument();
    expect(screen.getByText('1/3')).toBeInTheDocument();
    expect(container.querySelectorAll('.stat-bar-wrap')).toHaveLength(3);
  });

  it('hides the Team Stats tab when there are no stats', () => {
    renderHockey(teamsOf([], []));
    expect(screen.queryByRole('button', { name: 'Team Stats' })).not.toBeInTheDocument();
  });

  it('does not present scheduled season totals as in-game team stats', () => {
    render(
      <HockeyDetailContent
        game={{ league: 'NHL', status: { type: 'STATUS_SCHEDULED', state: 'pre' }, awayTeam, homeTeam }}
        data={{
          header: { competitions: [{ status: { type: { state: 'pre' } } }] },
          boxscore: { teams: teamsOf([stat('penaltyMinutes', '316')], [stat('penaltyMinutes', '409')]), players: [] },
        }}
      />
    );
    expect(screen.queryByRole('button', { name: 'Team Stats' })).not.toBeInTheDocument();
  });

  it('shows in-game team stats after puck drop', () => {
    render(
      <HockeyDetailContent
        game={{ league: 'NHL', status: { type: 'STATUS_IN_PROGRESS', state: 'in' }, awayTeam, homeTeam }}
        data={{
          header: { competitions: [{ status: { type: { state: 'in' } } }] },
          boxscore: { teams: teamsOf([stat('hits', '12')], [stat('hits', '15')]), players: [] },
        }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Team Stats' }));
    expect(screen.getByText('Hits')).toBeInTheDocument();
  });

  it.each([[[]], [null], [teamsOf(null, 'junk')], [teamsOf([null, 5], [{}])]])(
    'does not throw on malformed team data %j', (teams) => {
      expect(() => {
        renderHockey(teams);
      }).not.toThrow();
      expect(screen.queryByRole('button', { name: 'Team Stats' })).not.toBeInTheDocument();
    });
});
