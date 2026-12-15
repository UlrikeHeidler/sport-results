import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TeamScore } from './TeamScore';

const team = { name: 'Home', score: '0' };

describe('TeamScore for games that have not started', () => {
  it('shows a dash instead of 0', () => {
    render(<TeamScore team={team} game={{ status: { type: 'STATUS_SCHEDULED' } }} isHome />);
    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('still shows 0 once the game is under way', () => {
    render(<TeamScore team={team} game={{ status: { type: 'STATUS_IN_PROGRESS' } }} isHome />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
