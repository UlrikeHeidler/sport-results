import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import IncrementalUpdatesMonitor from './IncrementalUpdatesMonitor';

describe('IncrementalUpdatesMonitor', () => {
  it('renders the refresh chart on the Update Health tab', () => {
    render(<IncrementalUpdatesMonitor isVisible />);

    fireEvent.click(screen.getByRole('button', { name: 'Update Health' }));

    expect(screen.getByRole('heading', { name: 'Refresh duration over time' })).toBeInTheDocument();
    expect(screen.getByText(/No completed refreshes yet/)).toBeInTheDocument();
  });
});
