import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LeagueSelector from './LeagueSelector';

describe('LeagueSelector ranked-only filters', () => {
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
