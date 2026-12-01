import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RecentFailures from './RecentFailures';
import { describeFailure } from '../services/incrementalUpdates';
import { ApiError, NetworkError } from '../utils/errors';

describe('RecentFailures', () => {
  it('says so when nothing failed', () => {
    render(<RecentFailures samples={[{ league: 'nhl', status: 'success', startedAt: 1 }]} />);
    expect(screen.getByText('No failed refreshes recorded.')).toBeInTheDocument();
  });

  it('lists the newest failures first with league, message, status, reason and endpoint', () => {
    const samples = [
      { league: 'bl3', status: 'failed', startedAt: 1000, failure: { message: 'old', endpoint: null } },
      {
        league: 'nhl',
        status: 'failed',
        startedAt: 2000,
        failure: {
          message: 'The API request failed.',
          endpoint: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates=20261129',
          status: 503,
          reason: 'Failed to fetch',
        },
      },
      { league: 'mlb', status: 'cancelled', startedAt: 3000 },
    ];
    render(<RecentFailures samples={samples} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('NHL');
    expect(items[0]).toHaveTextContent('The API request failed. (HTTP 503) – Failed to fetch');
    expect(items[0]).toHaveTextContent('scoreboard?dates=20261129');
    expect(items[1]).toHaveTextContent('BL3');
  });

  it('shows at most the eight most recent failures', () => {
    const samples = Array.from({ length: 12 }, (_, index) => ({
      league: `l${index}`,
      status: 'failed',
      startedAt: index,
      failure: { message: 'x' },
    }));
    render(<RecentFailures samples={samples} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
  });
});

describe('describeFailure', () => {
  it('extracts endpoint and browser reason from a network error', () => {
    const error = new NetworkError('The API request failed.', {
      endpoint: 'https://example.test/a',
      originalError: 'Failed to fetch',
    });
    expect(describeFailure(error)).toEqual({
      message: 'The API request failed.',
      endpoint: 'https://example.test/a',
      status: null,
      reason: 'Failed to fetch',
    });
  });

  it('extracts the HTTP status from an API error', () => {
    const error = new ApiError('HTTP error! status: 503', 503, 'https://example.test/b');
    expect(describeFailure(error)).toMatchObject({ status: 503, endpoint: 'https://example.test/b' });
  });

  it('copes with non-error values', () => {
    expect(describeFailure('boom')).toEqual({ message: 'boom', endpoint: null, status: null, reason: null });
  });
});
