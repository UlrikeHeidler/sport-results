import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TeamSchedulePopup from './TeamSchedulePopup';
import { fetchTeamSchedule } from '../../services/teamSchedule';

vi.mock('../../services/teamSchedule', () => ({ fetchTeamSchedule: vi.fn() }));

const game = (key, extra = {}) => ({
  key, league: 'bundesliga1', date: Date.parse('2026-12-20T15:30:00Z'), state: 'pre', completed: false,
  isHome: true, opponent: { id: '9', name: 'Rival FC', abbreviation: 'RIV', logo: '' }, score: null, result: null, detail: null,
  ...extra,
});

const team = { id: '132', name: 'Bayern Munich', logo: 'https://a.espncdn.com/132.png' };
const open = (props = {}) => render(<TeamSchedulePopup team={team} league="bundesliga1" onClose={() => {}} {...props} />);

afterEach(() => vi.clearAllMocks());

describe('TeamSchedulePopup', () => {
  it('shows last results with scores and next games from different competitions', async () => {
    fetchTeamSchedule.mockResolvedValue({
      recent: [game('a', { state: 'post', completed: true, score: { own: 3, opponent: 1 }, result: 'W' })],
      upcoming: [game('b', { league: 'ucl' }), game('c', { league: 'dfb_pokal', isHome: false })],
      failedLeagues: [],
    });
    open();

    const results = await screen.findByRole('region', { name: 'Last results' });
    expect(within(results).getByText('3 – 1')).toBeInTheDocument();
    const next = screen.getByRole('region', { name: 'Next games' });
    expect(within(next).getAllByRole('listitem')).toHaveLength(2);
    expect(within(next).getByText('UCL')).toBeInTheDocument();
    expect(fetchTeamSchedule).toHaveBeenCalledWith({ league: 'bundesliga1', teamId: '132' }, expect.any(Object));
  });

  it('says so when there is nothing to show', async () => {
    fetchTeamSchedule.mockResolvedValue({ recent: [], upcoming: [], failedLeagues: [] });
    open();
    expect(await screen.findByText('No finished games found.')).toBeInTheDocument();
    expect(screen.getByText('No upcoming games scheduled.')).toBeInTheDocument();
  });

  it('shows an error with a retry, and fails closed without showing any games', async () => {
    fetchTeamSchedule.mockRejectedValueOnce(new Error('The schedule could not be loaded. Please try again.'));
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    expect(screen.queryByRole('region', { name: 'Next games' })).toBeNull();

    fetchTeamSchedule.mockResolvedValueOnce({ recent: [], upcoming: [], failedLeagues: [] });
    fireEvent.click(screen.getByText('Try again'));
    await screen.findByText('No finished games found.');
  });

  it('notes the competitions that failed to load', async () => {
    fetchTeamSchedule.mockResolvedValue({ recent: [], upcoming: [], failedLeagues: ['ucl'] });
    open();
    expect(await screen.findByText(/UCL could not be loaded/)).toBeInTheDocument();
  });

  it('renders hostile team and opponent names as plain text', async () => {
    const hostile = '<img src=x onerror=alert(1)>"><script>alert(1)</script>';
    fetchTeamSchedule.mockResolvedValue({
      recent: [], failedLeagues: [],
      upcoming: [game('x', { opponent: { id: '9', name: hostile, abbreviation: 'X', logo: '' } })],
    });
    open({ team: { id: '132', name: hostile } });
    await screen.findByRole('region', { name: 'Next games' });
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
    expect(screen.getAllByText(hostile).length).toBeGreaterThan(0);
  });

  it('closes with Escape, the close button and a click on the backdrop, but not a click inside', async () => {
    fetchTeamSchedule.mockResolvedValue({ recent: [], upcoming: [], failedLeagues: [] });
    const onClose = vi.fn();
    open({ onClose });
    await screen.findByText('No finished games found.');

    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByLabelText('Close schedule'));
    fireEvent.click(screen.getByRole('dialog').parentElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not show a stale answer after it was closed', async () => {
    let resolve;
    fetchTeamSchedule.mockReturnValue(new Promise((done) => { resolve = done; }));
    const { unmount } = open();
    unmount();
    resolve({ recent: [], upcoming: [], failedLeagues: [] });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
