import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import IncrementalUpdatesMonitor from './IncrementalUpdatesMonitor';
import { incrementalUpdatesManager } from '../services/incrementalUpdates';

describe('IncrementalUpdatesMonitor', () => {
  afterEach(() => {
    incrementalUpdatesManager.setDebugCaptureEnabled(false);
    incrementalUpdatesManager.clearDebugLogs();
    incrementalUpdatesManager.debugListeners.clear();
  });

  it('renders the refresh chart on the Update Health tab', () => {
    render(<IncrementalUpdatesMonitor isVisible />);

    fireEvent.click(screen.getByRole('button', { name: 'Update Health' }));

    expect(screen.getByRole('heading', { name: 'Refresh duration over time' })).toBeInTheDocument();
    expect(screen.getByText(/No completed refreshes yet/)).toBeInTheDocument();
  });

  it('captures future activity, keeps logs visible when disabled, and can clear them', () => {
    render(<IncrementalUpdatesMonitor isVisible />);
    fireEvent.click(screen.getByRole('button', { name: 'Debug' }));

    expect(screen.getByText(/does not start or force a refresh/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '🔍 Enable Debug' }));
    expect(screen.getByText('Debug capture enabled')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear logs' }));
    expect(screen.getByText('No debug logs yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '🔍 Disable Debug' }));
    expect(screen.getByText('Debug capture disabled')).toBeInTheDocument();
  });
});
