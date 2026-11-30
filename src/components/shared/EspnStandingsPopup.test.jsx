import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EspnStandingsPopup from './EspnStandingsPopup';
import { fetchEspnStandings } from '../../services/espnStandings';
import { LEAGUE_INFO } from '../../config/constants';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn() }));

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
});
