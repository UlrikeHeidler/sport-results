import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RequestDurationChart from './RequestDurationChart';

const samples = [
  {
    league: 'nfl',
    startedAt: 1000,
    durationMs: 500,
    status: 'success',
    gameCount: 12,
  },
  {
    league: 'nfl',
    startedAt: 2000,
    durationMs: 1200,
    status: 'failed',
    gameCount: null,
  },
  {
    league: 'nhl',
    startedAt: 3000,
    durationMs: 800,
    status: 'success',
    gameCount: 4,
  },
  {
    league: 'mlb',
    startedAt: 4000,
    durationMs: 300,
    status: 'cancelled',
    gameCount: null,
  },
];

describe('RequestDurationChart', () => {
  it('explains that measurements are unavailable before the first completed cycle', () => {
    render(<RequestDurationChart />);

    expect(screen.getByText(/No completed refreshes yet/)).toBeInTheDocument();
  });

  it('plots completed refreshes and excludes cancelled requests', () => {
    render(<RequestDurationChart samples={samples} />);

    expect(screen.getByRole('img', { name: /all leagues/i })).toBeInTheDocument();
    expect(screen.getByText(/latest 60 completed refreshes/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Filter refresh duration by league')).toBeInTheDocument();
    expect(document.querySelectorAll('.request-chart-point')).toHaveLength(2);
    expect(document.querySelectorAll('.request-chart-failure')).toHaveLength(1);
    expect(document.querySelectorAll('.request-chart-game-bar')).toHaveLength(2);
  });

  it('filters the chart to a selected league', () => {
    render(<RequestDurationChart samples={samples} />);

    fireEvent.change(screen.getByLabelText('Filter refresh duration by league'), {
      target: { value: 'nhl' },
    });

    expect(screen.getByRole('img', { name: /nhl/i })).toBeInTheDocument();
    expect(document.querySelectorAll('.request-chart-point')).toHaveLength(1);
    expect(document.querySelectorAll('.request-chart-failure')).toHaveLength(0);
  });
});
