import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EspnStandingsPopup from './EspnStandingsPopup';
import { fetchEspnStandings } from '../../services/espnStandings';
import { fetchEspnRankings } from '../../services/espnRankings';
import { LEAGUE_INFO } from '../../config/constants';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn() }));
// canShowRankings stays real, so only ranked games in leagues with polls ask for rankings.
vi.mock('../../services/espnRankings', async importOriginal => ({
  ...(await importOriginal()),
  fetchEspnRankings: vi.fn(),
}));

describe('EspnStandingsPopup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const game = {
    id: 'game-1',
    league: 'NBA',
    awayTeam: { id: '1' },
    homeTeam: { id: '2' },
  };

  it('shows the teams’ group table and bolds both matchup teams', async () => {
    fetchEspnStandings.mockResolvedValue([{
      id: '2',
      name: 'Central',
      rows: [
        { id: '1', name: 'Away Team', rank: 1, wins: 10, losses: 2, winPercentage: 0.833, gamesBehind: 0, isMatchupTeam: true },
        { id: '3', name: 'Other Team', rank: 2, wins: 8, losses: 4, winPercentage: 0.667, gamesBehind: 2, isMatchupTeam: false },
        { id: '2', name: 'Home Team', rank: 3, wins: 6, losses: 6, winPercentage: 0.5, gamesBehind: 4, isMatchupTeam: true },
      ],
    }]);

    render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Away Team/ })).toHaveClass('standings-matchup-team');
    expect(screen.getByRole('row', { name: /Other Team/ })).not.toHaveClass('standings-matchup-team');
    expect(screen.getByRole('row', { name: /Home Team/ })).toHaveClass('standings-matchup-team');
  });

  it.each([
    ['no rows', undefined],
    ['rows that are null', null],
    ['rows that are a string', 'Away Team'],
    ['rows that are an object', { id: '1' }],
    ['an empty list of rows', []],
  ])('still opens when a table arrives with %s', async (_label, rows) => {
    fetchEspnStandings.mockResolvedValue([{ id: '2', name: 'Broken table', tableFormat: 'record', rows }]);
    for (const tableFormat of ['points', 'hockey', 'record']) {
      fetchEspnStandings.mockResolvedValueOnce([{ id: '2', name: `Broken ${tableFormat}`, tableFormat, rows }]);
      const { unmount } = render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      expect(await screen.findByRole('heading', { name: `Broken ${tableFormat}` })).toBeInTheDocument();
      expect(screen.queryAllByRole('row')).toHaveLength(1); // only the header row
      unmount();
    }
  });

  it('renders draw and points columns for league-points tables', async () => {
    fetchEspnStandings.mockResolvedValue([{
      id: '1',
      name: 'Bundesliga',
      tableFormat: 'points',
      rows: [{
        id: '1',
        name: 'Away Team',
        rank: 1,
        wins: 7,
        draws: 3,
        losses: 1,
        points: 24,
        isMatchupTeam: true,
      }],
    }]);

    render(
      <EspnStandingsPopup
        game={{ ...game, league: 'BUNDESLIGA1' }}
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByRole('columnheader', { name: 'D' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'PTS' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'PCT' })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Away Team/ }))
        .getAllByRole('cell')
        .map(cell => cell.textContent),
    ).toEqual(['1', '7', '3', '1', '24']);
  });

  it('displays API errors and closes from the close button', async () => {
    const onClose = vi.fn();
    fetchEspnStandings.mockRejectedValue(new Error('Standings service unavailable.'));

    render(<EspnStandingsPopup game={game} onClose={onClose} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Standings service unavailable.');
    fireEvent.click(screen.getByRole('button', { name: 'Close standings' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes when the backdrop is clicked but stays open when the popup is clicked', () => {
    const onClose = vi.fn();
    fetchEspnStandings.mockResolvedValue([]);

    render(<EspnStandingsPopup game={game} onClose={onClose} />);

    const backdrop = document.querySelector('.standings-modal-backdrop');
    const popup = screen.getByRole('dialog');
    fireEvent.click(popup);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows a loading state while the standings request is pending', async () => {
    let resolveRequest;
    fetchEspnStandings.mockReturnValue(new Promise(resolve => {
      resolveRequest = resolve;
    }));

    render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading standings');
    resolveRequest([]);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});

const makeRow = (overrides = {}) => ({
  id: '1',
  name: 'Away Team',
  abbreviation: null,
  logo: '',
  rank: 1,
  wins: 10,
  losses: 2,
  winPercentage: 0.833,
  gamesBehind: 0,
  isMatchupTeam: false,
  ...overrides,
});

const makeGroup = (id, name, rows = [makeRow()]) => ({ id, name, tableFormat: 'record', rows });

describe('EspnStandingsPopup design and behavior', () => {
  const game = {
    id: 'game-1',
    league: 'NBA',
    awayTeam: { id: '1', name: 'Away Team' },
    homeTeam: { id: '2', name: 'Home Team' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    delete Element.prototype.scrollIntoView;
  });

  describe('header', () => {
    it('names the league and the matchup', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central')]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(await screen.findByText(LEAGUE_INFO.nba.fullName)).toBeInTheDocument();
      expect(screen.getByText('Away Team vs Home Team')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Standings' })).toBeInTheDocument();
    });

    it('shows just the league when team names are missing', async () => {
      fetchEspnStandings.mockResolvedValue([]);
      render(<EspnStandingsPopup game={{ ...game, awayTeam: { id: '1' }, homeTeam: { id: '2' } }} onClose={vi.fn()} />);

      expect(await screen.findByText(LEAGUE_INFO.nba.fullName)).toBeInTheDocument();
      expect(document.querySelector('.standings-matchup')).toBeNull();
    });

    it('falls back to the raw league code for unknown leagues', async () => {
      fetchEspnStandings.mockResolvedValue([]);
      render(<EspnStandingsPopup game={{ ...game, league: 'XYZ', awayTeam: undefined }} onClose={vi.fn()} />);

      expect(await screen.findByText('XYZ')).toBeInTheDocument();
    });
  });

  describe('matchup rows', () => {
    const rows = [
      makeRow({ id: '3', name: 'Other Team', rank: 1 }),
      makeRow({ id: '1', name: 'Away Team', rank: 2, isMatchupTeam: true }),
      makeRow({ id: '2', name: 'Home Team', rank: 3, isMatchupTeam: true }),
    ];

    it('marks only the matchup teams as current', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', rows)]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(screen.getByRole('row', { name: /Away Team/ })).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('row', { name: /Home Team/ })).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('row', { name: /Other Team/ })).not.toHaveAttribute('aria-current');
    });

    it('scrolls the first matchup team into view', async () => {
      Element.prototype.scrollIntoView = vi.fn();
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', rows)]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
      expect(Element.prototype.scrollIntoView.mock.contexts[0]).toBe(screen.getByRole('row', { name: /Away Team/ }));
    });

    it('does not fail where scrollIntoView is unavailable', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', rows)]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
    });
  });

  describe('team logos and abbreviations', () => {
    it('shows a logo and abbreviation when available', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', [
        makeRow({ logo: 'https://a.espncdn.com/away.png', abbreviation: 'AWY' }),
      ])]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(document.querySelector('.standings-team-logo')).toHaveAttribute('src', 'https://a.espncdn.com/away.png');
      expect(document.querySelector('.standings-team-abbr')).toHaveTextContent('AWY');
      expect(document.querySelector('.standings-team-abbr')).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByText('Away Team')).toBeInTheDocument();
    });

    it('omits the logo and abbreviation when the data has none', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central')]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(document.querySelector('.standings-team-logo')).toBeNull();
      expect(document.querySelector('.standings-team-abbr')).toBeNull();
    });

    it('skips an abbreviation that repeats the name', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', [makeRow({ abbreviation: 'Away Team' })])]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(document.querySelector('.standings-team-abbr')).toBeNull();
    });

    it('hides a logo that fails to load', async () => {
      fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', [
        makeRow({ logo: 'https://a.espncdn.com/broken.png' }),
      ])]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      const logo = document.querySelector('.standings-team-logo');
      fireEvent.error(logo);
      expect(logo.style.display).toBe('none');
    });
  });

  describe('multiple groups', () => {
    const groups = [
      makeGroup('1', 'Central', [makeRow({ id: '1', name: 'Away Team', isMatchupTeam: true })]),
      makeGroup('2', 'Pacific', [makeRow({ id: '2', name: 'Home Team', isMatchupTeam: true })]),
      makeGroup('3', 'Atlantic', [makeRow({ id: '9', name: 'Third Team' })]),
    ];

    const renderGroups = async () => {
      fetchEspnStandings.mockResolvedValue(groups);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('tablist');
    };

    it('shows tabs with the first group selected', async () => {
      await renderGroups();

      const tabs = screen.getAllByRole('tab');
      expect(tabs.map(tab => tab.textContent)).toEqual(['Central', 'Pacific', 'Atlantic']);
      expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
      expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Central');
      // the group name is already on the tab, so the heading is hidden visually only
      expect(screen.getByRole('heading', { name: 'Central' })).toHaveClass('standings-sr-only');
      expect(screen.getByRole('row', { name: /Away Team/ })).toBeInTheDocument();
      expect(screen.queryByRole('row', { name: /Home Team/ })).not.toBeInTheDocument();
    });

    it('switches groups when a tab is clicked', async () => {
      await renderGroups();

      fireEvent.click(screen.getByRole('tab', { name: 'Pacific' }));

      expect(screen.getByRole('tab', { name: 'Pacific' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('heading', { name: 'Pacific' })).toBeInTheDocument();
      expect(screen.getByRole('row', { name: /Home Team/ })).toBeInTheDocument();
      expect(screen.queryByRole('row', { name: /Away Team/ })).not.toBeInTheDocument();
    });

    it('only makes the selected tab reachable with Tab', async () => {
      await renderGroups();

      expect(screen.getByRole('tab', { name: 'Central' })).toHaveAttribute('tabindex', '0');
      expect(screen.getByRole('tab', { name: 'Pacific' })).toHaveAttribute('tabindex', '-1');
    });

    it('moves between tabs with the arrow, Home and End keys', async () => {
      await renderGroups();
      const tablist = screen.getByRole('tablist');

      fireEvent.keyDown(tablist, { key: 'ArrowRight' });
      expect(screen.getByRole('tab', { name: 'Pacific' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Pacific' })).toHaveFocus();

      fireEvent.keyDown(tablist, { key: 'End' });
      expect(screen.getByRole('tab', { name: 'Atlantic' })).toHaveAttribute('aria-selected', 'true');

      fireEvent.keyDown(tablist, { key: 'ArrowRight' });
      expect(screen.getByRole('tab', { name: 'Central' })).toHaveAttribute('aria-selected', 'true');

      fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
      expect(screen.getByRole('tab', { name: 'Atlantic' })).toHaveAttribute('aria-selected', 'true');

      fireEvent.keyDown(tablist, { key: 'Home' });
      expect(screen.getByRole('tab', { name: 'Central' })).toHaveAttribute('aria-selected', 'true');
    });

    it('ignores other keys on the tab list', async () => {
      await renderGroups();

      fireEvent.keyDown(screen.getByRole('tablist'), { key: 'a' });
      expect(screen.getByRole('tab', { name: 'Central' })).toHaveAttribute('aria-selected', 'true');
    });

    it('does not show tabs for a single group', async () => {
      fetchEspnStandings.mockResolvedValue([groups[0]]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Central' })).not.toHaveClass('standings-sr-only');
    });
  });

  describe('games played and goal difference (league tables)', () => {
    const leagueGame = { ...game, league: 'BUNDESLIGA1' };
    const leagueRow = (overrides = {}) => makeRow({
      wins: 7,
      draws: 3,
      losses: 1,
      points: 24,
      gamesPlayed: 11,
      goalDifference: 9,
      ...overrides,
    });
    const leagueGroup = rows => ({ id: '1', name: 'Bundesliga', tableFormat: 'points', rows });
    const cellsOf = name => within(screen.getByRole('row', { name }))
      .getAllByRole('cell')
      .map(cell => cell.textContent);

    it('adds GP and +/- columns around the results', async () => {
      fetchEspnStandings.mockResolvedValue([leagueGroup([leagueRow({ name: 'Dortmund' })])]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Bundesliga' });

      expect(screen.getAllByRole('columnheader').map(header => header.textContent))
        .toEqual(['#', 'Team', 'GP', 'W', 'D', 'L', '+/-', 'PTS']);
      expect(cellsOf(/Dortmund/)).toEqual(['1', '11', '7', '3', '1', '+9', '24']);
    });

    it('gives the new headers readable names', async () => {
      fetchEspnStandings.mockResolvedValue([leagueGroup([leagueRow()])]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Bundesliga' });

      expect(screen.getByRole('columnheader', { name: 'Games played' })).toHaveTextContent('GP');
      expect(screen.getByRole('columnheader', { name: 'Goal difference' })).toHaveTextContent('+/-');
    });

    it.each([
      [9, '+9'],
      [20, '+20'],
      [0, '0'],
      [-4, '-4'],
      [-14, '-14'],
      [null, '—'],
    ])('shows a goal difference of %s as %s', async (value, shown) => {
      fetchEspnStandings.mockResolvedValue([leagueGroup([
        leagueRow({ name: 'Dortmund', goalDifference: value }),
        // keeps the +/- column visible when the row under test has no value
        leagueRow({ id: '9', name: 'Other', goalDifference: 1 }),
      ])]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Bundesliga' });

      expect(cellsOf(/Dortmund/)[5]).toBe(shown);
    });

    it('shows a dash for a single missing games-played value', async () => {
      fetchEspnStandings.mockResolvedValue([leagueGroup([
        leagueRow({ name: 'Dortmund', gamesPlayed: null }),
        leagueRow({ id: '9', name: 'Other' }),
      ])]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Bundesliga' });

      expect(cellsOf(/Dortmund/)[1]).toBe('—');
    });

    it('leaves out a column when ESPN sent no numbers for it', async () => {
      fetchEspnStandings.mockResolvedValue([leagueGroup([
        leagueRow({ name: 'Dortmund', gamesPlayed: null }),
        leagueRow({ id: '9', name: 'Other', gamesPlayed: null }),
      ])]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Bundesliga' });

      expect(screen.queryByRole('columnheader', { name: 'Games played' })).not.toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Goal difference' })).toBeInTheDocument();
      expect(cellsOf(/Dortmund/)).toEqual(['1', '7', '3', '1', '+9', '24']);
    });

    it('does not add the columns to win-loss tables', async () => {
      fetchEspnStandings.mockResolvedValue([{
        id: '1',
        name: 'Central',
        tableFormat: 'record',
        rows: [makeRow({ name: 'Away Team', gamesPlayed: 12, goalDifference: 5 })],
      }]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Central' });

      expect(screen.queryByRole('columnheader', { name: 'Games played' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Goal difference' })).not.toBeInTheDocument();
    });
  });

  describe('qualification and relegation zones', () => {
    const leagueGame = { ...game, league: 'BUNDESLIGA1' };
    const championsLeague = { color: '#81D6AC', description: 'Champions League' };
    const europaLeague = { color: '#B2BFD0', description: 'Europa League' };
    const relegation = { color: '#FF7F84', description: 'Relegation' };
    const zoneRows = () => [
      makeRow({ id: '1', name: 'Dortmund', rank: 1, note: championsLeague }),
      makeRow({ id: '2', name: 'Bayern', rank: 2, note: championsLeague }),
      makeRow({ id: '3', name: 'Leverkusen', rank: 3, note: europaLeague }),
      makeRow({ id: '4', name: 'Mainz', rank: 4, note: null }),
      makeRow({ id: '5', name: 'Union', rank: 5, note: relegation }),
    ];
    const renderZones = async rows => {
      fetchEspnStandings.mockResolvedValue([{ id: '1', name: 'Bundesliga', tableFormat: 'points', rows }]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('heading', { name: 'Bundesliga' });
    };

    it('marks each zone with a coloured dot that has an accessible name', async () => {
      await renderZones(zoneRows());

      const dortmund = within(screen.getByRole('row', { name: /Dortmund/ })).getByRole('img');
      expect(dortmund).toHaveAccessibleName('Champions League');
      expect(dortmund).toHaveAttribute('title', 'Champions League');
      expect(dortmund).toHaveStyle({ backgroundColor: '#81D6AC' });

      expect(within(screen.getByRole('row', { name: /Leverkusen/ })).getByRole('img'))
        .toHaveAccessibleName('Europa League');
      expect(within(screen.getByRole('row', { name: /Union/ })).getByRole('img'))
        .toHaveStyle({ backgroundColor: '#FF7F84' });
    });

    it('keeps rank numbers readable and aligned for teams outside any zone', async () => {
      await renderZones(zoneRows());

      const mainz = screen.getByRole('row', { name: /Mainz/ });
      expect(within(mainz).queryByRole('img')).not.toBeInTheDocument();
      expect(mainz.querySelector('.standings-zone-dot--empty')).toHaveAttribute('aria-hidden', 'true');
      expect(within(mainz).getAllByRole('cell')[0]).toHaveTextContent('4');
      expect(within(screen.getByRole('row', { name: /Dortmund/ })).getAllByRole('cell')[0]).toHaveTextContent('1');
    });

    it('lists each zone once in a legend, in table order', async () => {
      await renderZones(zoneRows());

      const legend = screen.getByRole('list', { name: 'Table zones' });
      expect(within(legend).getAllByRole('listitem').map(item => item.textContent))
        .toEqual(['Champions League', 'Europa League', 'Relegation']);
      expect(legend.querySelector('.standings-legend-swatch')).toHaveStyle({ backgroundColor: '#81D6AC' });
      expect(legend.querySelector('.standings-legend-swatch')).toHaveAttribute('aria-hidden', 'true');
    });

    it('gives the table room for the markers', async () => {
      await renderZones(zoneRows());
      expect(document.querySelector('.standings-table')).toHaveClass('standings-table--zones');
    });

    it('shows no markers or legend when ESPN sent no zones', async () => {
      await renderZones([
        makeRow({ id: '1', name: 'Dortmund', rank: 1 }),
        makeRow({ id: '2', name: 'Bayern', rank: 2, note: null }),
      ]);

      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Table zones' })).not.toBeInTheDocument();
      expect(document.querySelector('.standings-table')).not.toHaveClass('standings-table--zones');
      expect(within(screen.getByRole('row', { name: /Dortmund/ })).getAllByRole('cell')[0]).toHaveTextContent('1');
    });

    it('still highlights the matchup teams in a table with zones', async () => {
      await renderZones([
        makeRow({ id: '1', name: 'Dortmund', rank: 1, note: championsLeague, isMatchupTeam: true }),
        makeRow({ id: '2', name: 'Bayern', rank: 2, note: championsLeague }),
      ]);

      expect(screen.getByRole('row', { name: /Dortmund/ })).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('row', { name: /Bayern/ })).not.toHaveAttribute('aria-current');
    });

    it('builds the legend for the selected tab only', async () => {
      fetchEspnStandings.mockResolvedValue([
        { id: '1', name: 'Group A', tableFormat: 'points', rows: [makeRow({ id: '1', name: 'Dortmund', note: championsLeague })] },
        { id: '2', name: 'Group B', tableFormat: 'points', rows: [makeRow({ id: '2', name: 'Union', note: relegation })] },
      ]);
      render(<EspnStandingsPopup game={leagueGame} onClose={vi.fn()} />);
      await screen.findByRole('tablist');

      expect(within(screen.getByRole('list', { name: 'Table zones' })).getAllByRole('listitem'))
        .toHaveLength(1);
      expect(screen.getByRole('list', { name: 'Table zones' })).toHaveTextContent('Champions League');

      fireEvent.click(screen.getByRole('tab', { name: 'Group B' }));
      expect(screen.getByRole('list', { name: 'Table zones' })).toHaveTextContent('Relegation');
      expect(screen.getByRole('list', { name: 'Table zones' })).not.toHaveTextContent('Champions League');
    });
  });

  describe('NHL tables', () => {
    const nhlGame = { ...game, league: 'NHL' };
    const hockeyRow = (overrides = {}) => makeRow({
      wins: 20,
      losses: 7,
      overtimeLosses: 5,
      gamesPlayed: 32,
      points: 45,
      winPercentage: 0.625,
      gamesBehind: 3,
      ...overrides,
    });
    const hockeyGroup = (name, rows, extra = {}) => ({ id: name, name, tableFormat: 'hockey', rows, ...extra });
    const renderHockey = async groups => {
      fetchEspnStandings.mockResolvedValue(groups);
      render(<EspnStandingsPopup game={nhlGame} onClose={vi.fn()} />);
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    };
    const cellsOf = name => within(screen.getByRole('row', { name }))
      .getAllByRole('cell')
      .map(cell => cell.textContent);

    it('shows GP, W, L, OTL and PTS, without PCT or GB', async () => {
      await renderHockey([hockeyGroup('Atlantic Division', [hockeyRow({ name: 'Buffalo' })])]);

      expect(screen.getAllByRole('columnheader').map(header => header.textContent))
        .toEqual(['#', 'Team', 'GP', 'W', 'L', 'OTL', 'PTS']);
      expect(screen.queryByRole('columnheader', { name: 'GB' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'PCT' })).not.toBeInTheDocument();
      expect(cellsOf(/Buffalo/)).toEqual(['1', '32', '20', '7', '5', '45']);
    });

    it('does not add the soccer draw or goal difference columns', async () => {
      await renderHockey([hockeyGroup('Atlantic Division', [hockeyRow({ name: 'Buffalo', draws: 2, goalDifference: 9 })])]);

      expect(screen.queryByRole('columnheader', { name: 'D' })).not.toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Goal difference' })).not.toBeInTheDocument();
    });

    it('names the overtime losses column for screen readers', async () => {
      await renderHockey([hockeyGroup('Atlantic Division', [hockeyRow()])]);

      expect(screen.getByRole('columnheader', { name: 'Overtime losses' })).toHaveTextContent('OTL');
      expect(screen.getByRole('columnheader', { name: 'Games played' })).toHaveTextContent('GP');
    });

    it.each([
      ['overtime losses', { overtimeLosses: null }, 'OTL'],
      ['games played', { gamesPlayed: null }, 'GP'],
    ])('leaves out the %s column when ESPN sent no numbers', async (_label, overrides, header) => {
      await renderHockey([hockeyGroup('Atlantic Division', [
        hockeyRow({ name: 'Buffalo', ...overrides }),
        hockeyRow({ id: '9', name: 'Boston', ...overrides }),
      ])]);

      expect(screen.queryByRole('columnheader', { name: header })).not.toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'PTS' })).toBeInTheDocument();
    });

    it('shows a dash for a single missing value', async () => {
      await renderHockey([hockeyGroup('Atlantic Division', [
        hockeyRow({ name: 'Buffalo', overtimeLosses: null, points: null }),
        hockeyRow({ id: '9', name: 'Boston' }),
      ])]);

      expect(cellsOf(/Buffalo/)).toEqual(['1', '32', '20', '7', '—', '—']);
    });

    it('shows the division and the conference as tabs', async () => {
      await renderHockey([
        hockeyGroup('Atlantic Division', [hockeyRow({ name: 'Buffalo', isMatchupTeam: true })]),
        hockeyGroup('Eastern Conference', [
          hockeyRow({ id: '8', name: 'Carolina', points: 50 }),
          hockeyRow({ name: 'Buffalo', rank: 2, isMatchupTeam: true }),
        ]),
      ]);

      expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Atlantic Division', 'Eastern Conference']);

      fireEvent.click(screen.getByRole('tab', { name: 'Eastern Conference' }));

      expect(screen.getByRole('heading', { name: 'Eastern Conference' })).toBeInTheDocument();
      expect(screen.getAllByRole('columnheader').map(header => header.textContent))
        .toEqual(['#', 'Team', 'GP', 'W', 'L', 'OTL', 'PTS']);
      expect(cellsOf(/Carolina/)[0]).toBe('1');
      expect(screen.getByRole('row', { name: /Buffalo/ })).toHaveAttribute('aria-current', 'true');
    });

    it('still shows playoff zones in a hockey table', async () => {
      await renderHockey([hockeyGroup('Eastern Conference', [
        hockeyRow({ name: 'Buffalo', note: { color: '#81D6AC', description: 'Playoff spot' } }),
        hockeyRow({ id: '9', name: 'Boston', rank: 2 }),
      ])]);

      expect(within(screen.getByRole('row', { name: /Buffalo/ })).getByRole('img')).toHaveAccessibleName('Playoff spot');
      expect(screen.getByRole('list', { name: 'Table zones' })).toHaveTextContent('Playoff spot');
    });
  });

  describe('college standings and rankings', () => {
    const collegeGame = {
      id: 'college-1',
      league: 'FBS',
      awayTeam: { id: '1', name: 'Georgia', ranking: 1 },
      homeTeam: { id: '2', name: 'Auburn', ranking: null },
    };
    const conference = (name = 'SEC', rows) => ({
      id: name,
      name,
      tableFormat: 'record',
      rows: rows ?? [
        makeRow({ id: '1', name: 'Georgia', rank: 1, wins: 9, losses: 0, winPercentage: 1, gamesBehind: null, isMatchupTeam: true }),
        makeRow({ id: '2', name: 'Auburn', rank: 2, wins: 5, losses: 4, winPercentage: 0.556, gamesBehind: null, isMatchupTeam: true }),
      ],
    });
    const pollRow = (id, name, rank, extra = {}) => ({
      id: String(id),
      name,
      abbreviation: null,
      logo: '',
      rank,
      previousRank: rank,
      points: 1500 - rank * 10,
      record: '9-0',
      isMatchupTeam: false,
      ...extra,
    });
    const makePoll = (name, rows, extra = {}) => ({ id: name, name, shortName: name, rows, ...extra });
    const apPoll = () => makePoll('AP Top 25', [
      pollRow(1, 'Georgia', 1, { isMatchupTeam: true, previousRank: 2 }),
      pollRow(7, 'Texas', 2, { previousRank: 1 }),
      pollRow(8, 'Ohio State', 3, { previousRank: 3 }),
      pollRow(9, 'Oregon', 4, { previousRank: null }),
    ], { shortName: 'AP Poll' });

    const renderCollege = async (props = {}) => {
      render(<EspnStandingsPopup game={collegeGame} onClose={vi.fn()} {...props} />);
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    };

    beforeEach(() => {
      fetchEspnRankings.mockReset();
      fetchEspnRankings.mockResolvedValue([]);
    });

    describe('fetching', () => {
      it('asks for rankings when a team is ranked', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        await renderCollege();

        expect(fetchEspnRankings).toHaveBeenCalledWith(collegeGame, { signal: expect.any(AbortSignal) });
      });

      it('does not ask for rankings when neither team is ranked', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        const unranked = { ...collegeGame, awayTeam: { id: '1', name: 'Georgia' } };
        render(<EspnStandingsPopup game={unranked} onClose={vi.fn()} />);
        await screen.findByRole('heading', { name: 'SEC' });

        expect(fetchEspnRankings).not.toHaveBeenCalled();
      });

      it('does not ask for rankings in leagues without polls', async () => {
        fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central')]);
        render(<EspnStandingsPopup game={{ ...game, awayTeam: { id: '1', name: 'Away', ranking: 3 } }} onClose={vi.fn()} />);
        await screen.findByRole('heading', { name: 'Central' });

        expect(fetchEspnRankings).not.toHaveBeenCalled();
      });

      it('aborts both requests when the popup closes', async () => {
        fetchEspnStandings.mockReturnValue(new Promise(() => {}));
        fetchEspnRankings.mockReturnValue(new Promise(() => {}));
        const { unmount } = render(<EspnStandingsPopup game={collegeGame} onClose={vi.fn()} />);

        const standingsSignal = fetchEspnStandings.mock.calls[0][1].signal;
        const rankingsSignal = fetchEspnRankings.mock.calls[0][1].signal;
        unmount();

        expect(standingsSignal.aborted).toBe(true);
        expect(rankingsSignal.aborted).toBe(true);
      });

      it('shows the loading state until both requests have finished', async () => {
        let finishRankings;
        fetchEspnStandings.mockResolvedValue([conference()]);
        fetchEspnRankings.mockReturnValue(new Promise(resolve => { finishRankings = resolve; }));
        render(<EspnStandingsPopup game={collegeGame} onClose={vi.fn()} />);

        await new Promise(resolve => setTimeout(resolve, 20));
        expect(screen.getByRole('status')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { name: 'SEC' })).not.toBeInTheDocument();

        finishRankings([apPoll()]);
        expect(await screen.findByRole('tablist')).toBeInTheDocument();
      });
    });

    describe('conference standings', () => {
      it('leaves out PCT and GB when ESPN sends neither', async () => {
        fetchEspnStandings.mockResolvedValue([conference('SEC', [
          makeRow({ id: '1', name: 'Georgia', wins: 9, losses: 0, winPercentage: null, gamesBehind: null, isMatchupTeam: true }),
        ])]);
        await renderCollege();

        expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual(['#', 'Team', 'W', 'L']);
      });

      it('shows PCT without GB when only the percentage is available', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        await renderCollege();

        expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual(['#', 'Team', 'W', 'L', 'PCT']);
        expect(within(screen.getByRole('row', { name: /Georgia/ })).getAllByRole('cell').map(cell => cell.textContent))
          .toEqual(['1', '9', '0', '1.000']);
      });

      it('keeps both PCT and GB for win-loss tables that have them', async () => {
        fetchEspnStandings.mockResolvedValue([makeGroup('1', 'Central', [
          makeRow({ id: '1', name: 'Away Team', winPercentage: 0.8, gamesBehind: 2 }),
        ])]);
        render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
        await screen.findByRole('heading', { name: 'Central' });

        expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual(['#', 'Team', 'W', 'L', 'PCT', 'GB']);
      });
    });

    describe('rankings tab', () => {
      it('adds a Rankings tab after the conference tabs', async () => {
        fetchEspnStandings.mockResolvedValue([conference('SEC'), conference('Big Ten')]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        const tabs = screen.getAllByRole('tab');
        expect(tabs.map(tab => tab.textContent)).toEqual(['SEC', 'Big Ten', 'Rankings']);
        expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
      });

      it('shows the ranking list with both teams marked when it is selected', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        fireEvent.click(screen.getByRole('tab', { name: 'Rankings' }));

        expect(screen.getByRole('heading', { name: 'AP Top 25' })).toBeInTheDocument();
        expect(screen.getAllByRole('columnheader').map(header => header.textContent))
          .toEqual(['#', 'Team', 'Record', 'Pts', 'Chg']);
        expect(within(screen.getByRole('row', { name: /Georgia/ })).getAllByRole('cell').map(cell => cell.textContent))
          .toEqual(['1', '9-0', '1490', '▲1']);
        expect(screen.getByRole('row', { name: /Georgia/ })).toHaveAttribute('aria-current', 'true');
        expect(screen.getByRole('row', { name: /Texas/ })).not.toHaveAttribute('aria-current');
        expect(screen.queryByRole('row', { name: /Auburn/ })).not.toBeInTheDocument();
      });

      it('shows the polls on their own when there are no conference standings', async () => {
        fetchEspnStandings.mockResolvedValue([]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'AP Top 25' })).not.toHaveClass('standings-sr-only');
        expect(screen.getByRole('row', { name: /Georgia/ })).toBeInTheDocument();
        expect(screen.queryByText('No standings available.')).not.toBeInTheDocument();
      });

      it('has no Rankings tab when no poll applies', async () => {
        fetchEspnStandings.mockResolvedValue([conference('SEC'), conference('Big Ten')]);
        fetchEspnRankings.mockResolvedValue([]);
        await renderCollege();

        expect(screen.queryByRole('tab', { name: 'Rankings' })).not.toBeInTheDocument();
      });

      it('moves the matchup team into view when the tab is opened', async () => {
        Element.prototype.scrollIntoView = vi.fn();
        fetchEspnStandings.mockResolvedValue([conference()]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();
        Element.prototype.scrollIntoView.mockClear();

        fireEvent.click(screen.getByRole('tab', { name: 'Rankings' }));

        expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
        expect(Element.prototype.scrollIntoView.mock.contexts.at(-1)).toBe(screen.getByRole('row', { name: /Georgia/ }));
      });

      it('can be reached with the keyboard', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' });

        expect(screen.getByRole('tab', { name: 'Rankings' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByRole('tab', { name: 'Rankings' })).toHaveFocus();
        expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Rankings');
      });

      it('shows team logos and abbreviations in the ranking list', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        fetchEspnRankings.mockResolvedValue([makePoll('AP Top 25', [
          pollRow(1, 'Georgia Bulldogs', 1, { isMatchupTeam: true, logo: 'https://a.espncdn.com/uga.png', abbreviation: 'UGA' }),
        ])]);
        await renderCollege();

        fireEvent.click(screen.getByRole('tab', { name: 'Rankings' }));

        expect(document.querySelector('.standings-team-logo')).toHaveAttribute('src', 'https://a.espncdn.com/uga.png');
        expect(document.querySelector('.standings-team-abbr')).toHaveTextContent('UGA');
      });
    });

    describe('several polls', () => {
      const coachesPoll = () => makePoll('Coaches Poll', [
        pollRow(2, 'Auburn', 1, { isMatchupTeam: true, record: '5-4' }),
        pollRow(1, 'Georgia', 2, { isMatchupTeam: true }),
      ]);

      it('lets the user switch between polls', async () => {
        fetchEspnStandings.mockResolvedValue([]);
        fetchEspnRankings.mockResolvedValue([apPoll(), coachesPoll()]);
        await renderCollege();

        const group = screen.getByRole('group', { name: 'Poll' });
        const ap = within(group).getByRole('button', { name: 'AP Poll' });
        const coaches = within(group).getByRole('button', { name: 'Coaches Poll' });
        expect(ap).toHaveAttribute('aria-pressed', 'true');
        expect(coaches).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByRole('heading', { name: 'AP Top 25' })).toBeInTheDocument();

        fireEvent.click(coaches);

        expect(coaches).toHaveAttribute('aria-pressed', 'true');
        expect(ap).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByRole('heading', { name: 'Coaches Poll' })).toBeInTheDocument();
        expect(screen.getByRole('row', { name: /Auburn/ })).toHaveAttribute('aria-current', 'true');
        expect(screen.getByRole('row', { name: /Georgia/ })).toHaveAttribute('aria-current', 'true');
        expect(screen.queryByRole('row', { name: /Texas/ })).not.toBeInTheDocument();
      });

      it('has no poll switcher for a single poll', async () => {
        fetchEspnStandings.mockResolvedValue([]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        expect(screen.queryByRole('group', { name: 'Poll' })).not.toBeInTheDocument();
      });
    });

    describe('rank changes and optional columns', () => {
      const renderPoll = async rows => {
        fetchEspnStandings.mockResolvedValue([]);
        fetchEspnRankings.mockResolvedValue([makePoll('AP Top 25', rows)]);
        await renderCollege();
      };
      const changeCell = name => within(screen.getByRole('row', { name })).getAllByRole('cell').at(-1);

      it('shows how far each team moved since the last poll', async () => {
        await renderPoll([
          pollRow(1, 'Georgia', 1, { isMatchupTeam: true, previousRank: 4 }),
          pollRow(2, 'Texas', 2, { previousRank: 1 }),
          pollRow(3, 'Ohio State', 3, { previousRank: 3 }),
          pollRow(4, 'Oregon', 4, { previousRank: null }),
        ]);

        expect(changeCell(/Georgia/)).toHaveTextContent('▲3');
        expect(changeCell(/Georgia/)).toHaveClass('standings-change--up');
        expect(within(changeCell(/Georgia/)).getByTitle('Up 3')).toHaveAccessibleName('Up 3');
        expect(changeCell(/Texas/)).toHaveTextContent('▼1');
        expect(changeCell(/Texas/)).toHaveClass('standings-change--down');
        expect(within(changeCell(/Texas/)).getByTitle('Down 1')).toBeInTheDocument();
        expect(changeCell(/Ohio State/)).toHaveTextContent('—');
        expect(changeCell(/Ohio State/)).toHaveClass('standings-change--same');
        expect(within(changeCell(/Ohio State/)).getByTitle('No change')).toBeInTheDocument();
        expect(changeCell(/Oregon/)).toHaveTextContent('NEW');
        expect(changeCell(/Oregon/)).toHaveClass('standings-change--new');
        expect(within(changeCell(/Oregon/)).getByTitle('New in the poll')).toBeInTheDocument();
      });

      it('names the change column for screen readers', async () => {
        await renderPoll([pollRow(1, 'Georgia', 1, { isMatchupTeam: true })]);
        expect(screen.getByRole('columnheader', { name: 'Change since the last poll' })).toHaveTextContent('Chg');
      });

      it('leaves out the change column when there is no previous poll', async () => {
        await renderPoll([
          pollRow(1, 'Georgia', 1, { isMatchupTeam: true, previousRank: null }),
          pollRow(2, 'Texas', 2, { previousRank: null }),
        ]);

        expect(screen.queryByRole('columnheader', { name: /Change/ })).not.toBeInTheDocument();
        expect(screen.queryByText('NEW')).not.toBeInTheDocument();
      });

      it('leaves out the record and points columns when ESPN sends none', async () => {
        await renderPoll([pollRow(1, 'Georgia', 1, { isMatchupTeam: true, record: null, points: null })]);

        expect(screen.getAllByRole('columnheader').map(header => header.textContent)).toEqual(['#', 'Team', 'Chg']);
      });

      it('shows a dash for a single missing record or points value', async () => {
        await renderPoll([
          pollRow(1, 'Georgia', 1, { isMatchupTeam: true, record: null, points: null }),
          pollRow(2, 'Texas', 2),
        ]);

        const cells = within(screen.getByRole('row', { name: /Georgia/ })).getAllByRole('cell').map(cell => cell.textContent);
        expect(cells.slice(0, 4)).toEqual(['1', '—', '—', '—']);
      });
    });

    describe('failures', () => {
      it('keeps the standings when the rankings cannot be loaded', async () => {
        fetchEspnStandings.mockResolvedValue([conference()]);
        fetchEspnRankings.mockRejectedValue(new Error('rankings are down'));
        await renderCollege();

        expect(screen.getByRole('heading', { name: 'SEC' })).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.queryByRole('tab', { name: 'Rankings' })).not.toBeInTheDocument();
      });

      it('shows the rankings with a notice when the standings cannot be loaded', async () => {
        fetchEspnStandings.mockRejectedValue(new Error('Standings service unavailable.'));
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        expect(screen.getByRole('row', { name: /Georgia/ })).toBeInTheDocument();
        expect(screen.getByText(/Standings are unavailable right now \(Standings service unavailable\.\)/)).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      });

      it('retries both requests from the notice', async () => {
        fetchEspnStandings
          .mockRejectedValueOnce(new Error('Standings service unavailable.'))
          .mockResolvedValueOnce([conference()]);
        fetchEspnRankings.mockResolvedValue([apPoll()]);
        await renderCollege();

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        expect(await screen.findByRole('tab', { name: 'SEC' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Rankings' })).toBeInTheDocument();
        expect(screen.queryByText(/Standings are unavailable/)).not.toBeInTheDocument();
        expect(fetchEspnStandings).toHaveBeenCalledTimes(2);
        expect(fetchEspnRankings).toHaveBeenCalledTimes(2);
      });

      it('still shows the error screen when there is nothing to show', async () => {
        fetchEspnStandings.mockRejectedValue(new Error('Standings service unavailable.'));
        fetchEspnRankings.mockResolvedValue([]);
        await renderCollege();

        expect(screen.getByRole('alert')).toHaveTextContent('Standings service unavailable.');
        expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
      });

      it('says there is nothing to show when neither request returns data', async () => {
        fetchEspnStandings.mockResolvedValue([]);
        fetchEspnRankings.mockResolvedValue([]);
        await renderCollege();

        expect(screen.getByText('No standings available.')).toBeInTheDocument();
      });
    });
  });

  describe('loading and errors', () => {
    it('shows a skeleton for sighted users and text for screen readers', () => {
      fetchEspnStandings.mockReturnValue(new Promise(() => {}));
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(screen.getByRole('status')).toHaveTextContent('Loading standings');
      expect(document.querySelectorAll('.standings-skeleton-row')).toHaveLength(8);
      expect(document.querySelector('.standings-skeleton')).toHaveAttribute('aria-hidden', 'true');
    });

    it('offers a retry after an error and shows the standings when it works', async () => {
      fetchEspnStandings
        .mockRejectedValueOnce(new Error('Standings service unavailable.'))
        .mockResolvedValueOnce([makeGroup('1', 'Central')]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(await screen.findByRole('alert')).toHaveTextContent('Standings service unavailable.');
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(fetchEspnStandings).toHaveBeenCalledTimes(2);
    });

    it('shows a loading state again while retrying', async () => {
      fetchEspnStandings
        .mockRejectedValueOnce(new Error('nope'))
        .mockReturnValueOnce(new Promise(() => {}));
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('alert');

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('uses a generic message for non-Error failures', async () => {
      fetchEspnStandings.mockRejectedValue('nope');
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load standings.');
    });

    it('does not show an error for an aborted request', async () => {
      fetchEspnStandings.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('says when there are no standings', async () => {
      fetchEspnStandings.mockResolvedValue([]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(await screen.findByText('No standings available.')).toBeInTheDocument();
    });
  });

  describe('keyboard and focus', () => {
    it('moves focus into the dialog when it opens', () => {
      fetchEspnStandings.mockResolvedValue([]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);

      expect(screen.getByRole('dialog')).toHaveFocus();
    });

    it('gives focus back to the opener when it closes', () => {
      fetchEspnStandings.mockResolvedValue([]);
      const opener = document.createElement('button');
      document.body.append(opener);
      opener.focus();

      const { unmount } = render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      expect(opener).not.toHaveFocus();

      unmount();
      expect(opener).toHaveFocus();
      opener.remove();
    });

    it('closes on Escape', () => {
      fetchEspnStandings.mockResolvedValue([]);
      const onClose = vi.fn();
      render(<EspnStandingsPopup game={game} onClose={onClose} />);

      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('uses the latest onClose callback', () => {
      fetchEspnStandings.mockResolvedValue([]);
      const first = vi.fn();
      const second = vi.fn();
      const { rerender } = render(<EspnStandingsPopup game={game} onClose={first} />);

      rerender(<EspnStandingsPopup game={game} onClose={second} />);
      fireEvent.keyDown(document.body, { key: 'Escape' });

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('stops listening for keys after it closes', () => {
      fetchEspnStandings.mockResolvedValue([]);
      const onClose = vi.fn();
      const { unmount } = render(<EspnStandingsPopup game={game} onClose={onClose} />);

      unmount();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('keeps Tab inside the dialog', async () => {
      fetchEspnStandings.mockResolvedValue([
        makeGroup('1', 'Central'),
        makeGroup('2', 'Pacific'),
      ]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('tablist');

      const close = screen.getByRole('button', { name: 'Close standings' });
      const selectedTab = screen.getByRole('tab', { name: 'Central' });

      // Tab from the last focusable element wraps to the first
      selectedTab.focus();
      expect(fireEvent.keyDown(selectedTab, { key: 'Tab' })).toBe(false);
      expect(close).toHaveFocus();

      // Shift+Tab from the first wraps to the last
      expect(fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })).toBe(false);
      expect(selectedTab).toHaveFocus();

      // Shift+Tab from the dialog itself goes to the last element
      screen.getByRole('dialog').focus();
      expect(fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true })).toBe(false);
      expect(selectedTab).toHaveFocus();
    });

    it('lets Tab move normally between elements in the middle', async () => {
      fetchEspnStandings.mockResolvedValue([
        makeGroup('1', 'Central'),
        makeGroup('2', 'Pacific'),
      ]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      await screen.findByRole('tablist');

      const close = screen.getByRole('button', { name: 'Close standings' });
      close.focus();

      expect(fireEvent.keyDown(close, { key: 'Tab' })).toBe(true);
    });

    it('pulls focus back in when it has escaped the dialog', async () => {
      fetchEspnStandings.mockResolvedValue([]);
      render(<EspnStandingsPopup game={game} onClose={vi.fn()} />);
      const outside = document.createElement('button');
      document.body.append(outside);
      outside.focus();

      expect(fireEvent.keyDown(outside, { key: 'Tab' })).toBe(false);
      expect(screen.getByRole('button', { name: 'Close standings' })).toHaveFocus();
      outside.remove();
    });

    it('ignores other keys', () => {
      fetchEspnStandings.mockResolvedValue([]);
      const onClose = vi.fn();
      render(<EspnStandingsPopup game={game} onClose={onClose} />);

      expect(fireEvent.keyDown(document.body, { key: 'a' })).toBe(true);
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it('says the table is regular-season standings during the playoffs only', async () => {
    fetchEspnStandings.mockResolvedValue([]);
    const playoffGame = {
      ...game,
      league: 'MLS',
      seasonType: { type: 13835, slug: 'western-conference-playoffs---round-one' },
    };

    const { unmount } = render(<EspnStandingsPopup game={playoffGame} onClose={vi.fn()} />);
    expect(await screen.findByText(/Regular-season standings/)).toBeInTheDocument();
    unmount();

    render(<EspnStandingsPopup game={{ ...playoffGame, seasonType: { type: 13846, slug: 'regular-season' } }} onClose={vi.fn()} />);
    await waitFor(() => expect(fetchEspnStandings).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/Regular-season standings/)).not.toBeInTheDocument();
  });
});
