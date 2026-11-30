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
