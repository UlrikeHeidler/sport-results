import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LeagueSelector from './LeagueSelector';

describe('LeagueSelector ranked-only filters', () => {
  it('offers the 3. Liga as a selectable soccer league', () => {
    const onLeagueToggle = vi.fn();
    render(
      <LeagueSelector
        selectedLeagues={[]}
        onLeagueToggle={onLeagueToggle}
        onSelectLeagues={vi.fn()}
        availableLeagues={['bl3']}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '3. Liga' }));
    expect(onLeagueToggle).toHaveBeenCalledWith('bl3');
  });

  describe('soccer sections', () => {
    const club = ['bundesliga1', 'bundesliga2', 'bl3', 'dfb_pokal', 'ucl', 'mls'];
    const nations = ['fifa_world', 'fifa_wwc', 'uefa_nations', 'wcq_uefa', 'uefa_euro'];

    it('splits soccer into Club Soccer and Nations Soccer sections', () => {
      const { container } = render(
        <LeagueSelector selectedLeagues={[]} onLeagueToggle={vi.fn()} onSelectLeagues={vi.fn()}
          availableLeagues={[...club, ...nations]} />
      );
      const sections = [...container.querySelectorAll('.sport-group')];
      expect(sections.map(s => s.querySelector('.sport-name').textContent)).toEqual(['Club Soccer', 'Nations Soccer']);
      expect(sections[0].querySelectorAll('.league-chip')).toHaveLength(club.length);
      expect(sections[1].querySelectorAll('.league-chip')).toHaveLength(nations.length);
    });

    it('toggles only the leagues of the clicked soccer section', () => {
      const onSelectLeagues = vi.fn();
      render(
        <LeagueSelector selectedLeagues={['nfl', 'fifa_world']} onLeagueToggle={vi.fn()} onSelectLeagues={onSelectLeagues}
          availableLeagues={['nfl', ...club, ...nations]} />
      );
      fireEvent.click(screen.getByTitle('Toggle all Club Soccer leagues'));
      const next = onSelectLeagues.mock.calls[0][0];
      expect(next).toEqual(expect.arrayContaining([...club, 'nfl', 'fifa_world']));
      expect(next).not.toContain('fifa_wwc');

      fireEvent.click(screen.getByTitle('Toggle all Nations Soccer leagues'));
      expect(onSelectLeagues.mock.calls[1][0]).toEqual(expect.arrayContaining(nations));
    });

    it('hides a section with no available leagues and ignores unknown league keys', () => {
      render(
        <LeagueSelector selectedLeagues={[]} onLeagueToggle={vi.fn()} onSelectLeagues={vi.fn()}
          availableLeagues={['mls', '<img src=x onerror=alert(1)>', '__proto__']} />
      );
      expect(screen.getByText('Club Soccer')).toBeInTheDocument();
      expect(screen.queryByText('Nations Soccer')).toBeNull();
      expect(screen.getAllByRole('button', { name: /^(MLS)$/ })).toHaveLength(1);
      expect(document.body.innerHTML).not.toContain('<img src=x');
    });
  });

  it('offers DEL and DEL2 in the hockey group', () => {
    const onLeagueToggle = vi.fn();
    render(
      <LeagueSelector
        selectedLeagues={[]}
        onLeagueToggle={onLeagueToggle}
        onSelectLeagues={vi.fn()}
        availableLeagues={['del', 'del2']}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'DEL' }));
    fireEvent.click(screen.getByRole('button', { name: 'DEL2' }));

    expect(onLeagueToggle).toHaveBeenNthCalledWith(1, 'del');
    expect(onLeagueToggle).toHaveBeenNthCalledWith(2, 'del2');
  });

  it('pairs T25 switches with the corresponding league chips', () => {
    const onRankedOnlyFilterChange = vi.fn();
    const { container } = render(
      <LeagueSelector
        selectedLeagues={['fbs', 'fcs', 'ncaam', 'ncaaw']}
        onLeagueToggle={vi.fn()}
        onSelectLeagues={vi.fn()}
        availableLeagues={['fbs', 'fcs', 'ncaam', 'ncaaw']}
        rankedOnlyFilters={{ collegeFootball: false, ncaam: true, ncaaw: false }}
        onRankedOnlyFilterChange={onRankedOnlyFilterChange}
      />
    );

    const footballT25 = screen.getByLabelText('T25 college football only');
    const mensT25 = screen.getByLabelText('T25 men’s college basketball only');
    const womensT25 = screen.getByLabelText('T25 women’s college basketball only');

    expect(footballT25).not.toBeChecked();
    expect(mensT25).toBeChecked();
    expect(womensT25).not.toBeChecked();
    expect(footballT25.closest('.league-filter-group').textContent).toContain('FBS');
    expect(footballT25.closest('.league-filter-group').textContent).toContain('FCS');
    expect(mensT25.closest('.league-filter-group').textContent).toContain('NCAAM');
    expect(womensT25.closest('.league-filter-group').textContent).toContain('NCAAW');

    fireEvent.click(footballT25);
    expect(onRankedOnlyFilterChange).toHaveBeenCalledWith('collegeFootball', true);

    expect(container.querySelectorAll('.ranked-filter-toggle')).toHaveLength(3);
  });
});
