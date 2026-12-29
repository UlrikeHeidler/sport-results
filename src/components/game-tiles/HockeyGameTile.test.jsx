import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HockeyGameTile from './HockeyGameTile';
import { fetchGameSummary } from '../../services/sportsApi';
import { normalizeGameSummary } from '../../services/normalizeGameSummary';
import { isShootoutInProgress } from '../shared/ShootoutTracker';

vi.mock('./BaseGameTile', () => ({
  default: ({ renderAdditionalInfo, gameTimeEstimate, gameTimeDetail, isInDetailMode }) => (
    <>
      <div className="game-time">
        {gameTimeEstimate}
        {isInDetailMode && gameTimeDetail && (
          <span className="game-time-detail"> · {gameTimeDetail}</span>
        )}
      </div>
      {renderAdditionalInfo()}
    </>
  ),
}));

vi.mock('../../services/sportsApi', () => ({
  fetchGameSummary: vi.fn(),
}));

vi.mock('../../services/normalizeGameSummary', () => ({
  normalizeGameSummary: vi.fn(),
}));

describe('HockeyGameTile last-play marker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('only identifies an active shootout while the event is in progress', () => {
    const shootoutHeader = {
      competitions: [{
        status: { period: 5, type: { state: 'in', detail: 'In SO' } },
      }],
    };

    expect(isShootoutInProgress({ status: { type: 'STATUS_IN_PROGRESS' } }, shootoutHeader)).toBe(true);
    expect(isShootoutInProgress(
      { status: { type: 'STATUS_FINAL', completed: true } },
      shootoutHeader
    )).toBe(false);
  });

  it('uses the current scoreboard period instead of stale shootout summary status after a backward seek', () => {
    const staleShootoutHeader = {
      competitions: [{
        status: { period: 5, type: { state: 'in', detail: 'In SO' } },
      }],
    };

    expect(isShootoutInProgress({
      seasonType: { type: 2, slug: 'regular-season' },
      status: { type: 'STATUS_IN_PROGRESS', period: 2 },
    }, staleShootoutHeader)).toBe(false);
  });

  it('shows estimated power-play time and manpower above the last-play text', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.mocked(fetchGameSummary).mockResolvedValue({
      header: { competitions: [{ status: { period: 2, type: { state: 'in' } } }] },
      plays: [{
        id: 'penalty',
        period: { number: 2 },
        clock: { displayValue: '10:30' },
        type: { text: 'Penalty', penaltyMinutes: '2', penaltyType: 'Minor' },
        team: { id: 'tb' },
      }],
    });
    vi.mocked(normalizeGameSummary).mockReturnValue({});
    render(
      <HockeyGameTile game={{
        id: 'nhl-game',
        league: 'NHL',
        status: { type: 'STATUS_IN_PROGRESS', period: 2, displayClock: '8:30' },
        homeTeam: { id: 'car', abbreviation: 'CAR' },
        awayTeam: { id: 'tb', abbreviation: 'TB' },
        situation: { lastPlay: 'Carolina shot on goal' },
      }} />
    );

    const text = await screen.findByText('Carolina shot on goal');
    const block = text.closest('.hockey-last-play-text');
    expect(block.children[0]).toHaveTextContent('CAR PP · ~1:00 · 5-on-4');
    expect(block.children[1]).toHaveTextContent('Carolina shot on goal');
  });

  it('shows power-play time and manpower next to the game time in detail mode only', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.mocked(fetchGameSummary).mockResolvedValue({
      header: { competitions: [{ status: { period: 2, type: { state: 'in' } } }] },
      plays: [{
        id: 'penalty',
        period: { number: 2 },
        clock: { displayValue: '10:30' },
        type: { text: 'Penalty', penaltyMinutes: '2', penaltyType: 'Minor' },
        team: { id: 'tb' },
      }],
    });
    vi.mocked(normalizeGameSummary).mockReturnValue({});
    const game = {
      id: 'nhl-game',
      league: 'NHL',
      status: { type: 'STATUS_IN_PROGRESS', period: 2, displayClock: '8:30' },
      homeTeam: { id: 'car', abbreviation: 'CAR' },
      awayTeam: { id: 'tb', abbreviation: 'TB' },
      situation: { lastPlay: 'Carolina shot on goal' },
    };

    const regularTile = render(<HockeyGameTile game={game} />);
    await waitFor(() => expect(fetchGameSummary).toHaveBeenCalled());
    expect(regularTile.container.querySelector('.game-time-detail')).toBeNull();
    regularTile.unmount();

    vi.mocked(fetchGameSummary).mockClear();
    const detailTile = render(<HockeyGameTile game={game} isInDetailMode />);
    await waitFor(() => {
      expect(detailTile.container.querySelector('.game-time-detail'))
        .toHaveTextContent('CAR PP · ~1:00 · 5-on-4');
    });
    expect(detailTile.container.querySelector('.game-time')).toHaveTextContent('CAR PP · ~1:00 · 5-on-4');
  });

  it('shows the estimated next-period time in the shared game-time field', () => {
    const { container } = render(
      <HockeyGameTile game={{
        id: 'nhl-game',
        league: 'NHL',
        seasonType: { type: 2, slug: 'regular-season' },
        status: {
          type: 'STATUS_END_PERIOD',
          period: 2,
          intermissionSecondsRemaining: 12 * 60,
        },
        situation: { lastPlay: 'A previous play' },
      }} />
    );

    expect(container.querySelector('.game-time'))
      .toHaveTextContent('3rd Period starting in ~12 min');
    expect(container.querySelector('.hockey-last-play-description'))
      .toHaveTextContent('A previous play');
  });

  it.each([
    ['goal', '🥅'],
    ['penalty', '🚫'],
  ])('renders a %s marker before the logo and play text in one row', (type, marker) => {
    const text = type === 'penalty' ? 'Jeremy Lauzon Minor' : 'Trevor Connelly Goal';
    const game = {
      id: 'nhl-game',
      league: 'NHL',
      status: { type: 'STATUS_FINAL' },
      awayTeam: { id: 'away-team', logo: '/away.png' },
      homeTeam: { id: 'home-team', logo: '/home.png' },
      situation: {
        lastPlay: text,
        lastPlayTeam: 'away-team',
        timeline: [
          { type, text, team: 'away-team' },
        ],
      },
    };

    const { container } = render(<HockeyGameTile game={game} />);
    const row = container.querySelector('.hockey-last-play');

    expect(row.children).toHaveLength(3);
    expect(row.children[0]).toHaveTextContent(marker);
    expect(row.children[1]).toHaveClass('nhl-timeline-logo');
    expect(row.children[2]).toHaveClass('hockey-last-play-text');
    expect(row.children[2]).toHaveTextContent(text);
    expect(container.querySelector('.hockey-timeline')).toBeNull();
  });

  it('does not show a previous event marker for an ordinary last play', () => {
    const game = {
      id: 'nhl-game',
      league: 'NHL',
      status: { type: 'STATUS_FINAL' },
      awayTeam: { id: 'away-team', logo: '/away.png' },
      situation: {
        lastPlay: 'Faceoff won',
        lastPlayTeam: 'away-team',
        timeline: [{ type: 'penalty', text: 'Earlier penalty', team: 'away-team' }],
      },
    };

    const { container } = render(<HockeyGameTile game={game} />);

    expect(container.querySelector('.hockey-last-play-marker')).toBeNull();
    expect(container.querySelector('.hockey-last-play-text')).toHaveTextContent('Faceoff won');
  });

  it('replaces the last play with current shootout attempts while a shootout is live', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const summary = {
      header: {
        competitions: [{
          status: { period: 5, type: { state: 'in', detail: 'In SO' } },
        }],
      },
      plays: [
        {
          id: 'attempt-1',
          type: { text: 'Shot' },
          text: 'Ottawa attempt saved',
          team: { id: 'away-team' },
          period: { number: 5, displayValue: 'SO' },
        },
        {
          id: 'attempt-2',
          type: { text: 'Goal' },
          text: 'Islanders shootout goal',
          scoreValue: 1,
          team: { id: 'home-team' },
          period: { number: 5, displayValue: 'SO' },
        },
      ],
    };
    vi.mocked(fetchGameSummary).mockResolvedValue(summary);
    vi.mocked(normalizeGameSummary).mockReturnValue({});
    const game = {
      id: 'nhl-game',
      league: 'NHL',
      status: { type: 'STATUS_IN_PROGRESS', period: 5, altDetail: 'SO' },
      awayTeam: { id: 'away-team', abbreviation: 'OTT', logo: '/away.png' },
      homeTeam: { id: 'home-team', abbreviation: 'NYI', logo: '/home.png' },
      situation: { lastPlay: 'Outdated live play' },
    };

    render(<HockeyGameTile game={game} />);

    await waitFor(() => expect(screen.getByRole('group', { name: 'Shootout results' })).toBeInTheDocument());
    expect(screen.getByLabelText('OTT: 0 goals from 1 attempts')).toBeInTheDocument();
    expect(screen.getByLabelText('NYI: 1 goals from 1 attempts')).toBeInTheDocument();
    expect(screen.queryByText('Outdated live play')).not.toBeInTheDocument();
  });

  it('refreshes shootout results every five seconds while the tile is live', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('IntersectionObserver', undefined);
    const summary = {
      header: {
        competitions: [{
          status: { period: 5, type: { state: 'in', detail: 'In SO' } },
        }],
      },
      plays: [{
        id: 'attempt',
        type: { text: 'Shot' },
        team: { id: 'away-team' },
        period: { number: 5, displayValue: 'SO' },
      }],
    };
    vi.mocked(fetchGameSummary).mockResolvedValue(summary);
    vi.mocked(normalizeGameSummary).mockReturnValue({});
    render(
      <HockeyGameTile
        game={{
          id: 'nhl-game',
          league: 'NHL',
          status: { type: 'STATUS_IN_PROGRESS', period: 5, altDetail: 'SO' },
          awayTeam: { id: 'away-team', abbreviation: 'OTT' },
          homeTeam: { id: 'home-team', abbreviation: 'NYI' },
          situation: { lastPlay: 'Live play' },
        }}
      />
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchGameSummary).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetchGameSummary).toHaveBeenCalledTimes(2);
  });

  it('refreshes replay summaries at the configured demo interval', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('IntersectionObserver', undefined);
    vi.mocked(fetchGameSummary).mockResolvedValue({
      header: { competitions: [{ status: { period: 2, type: { state: 'in' } } }] },
      plays: [],
    });
    vi.mocked(normalizeGameSummary).mockReturnValue({});
    render(
      <HockeyGameTile
        refreshInterval={1}
        game={{
          id: 'nhl-game',
          league: 'NHL',
          status: { type: 'STATUS_IN_PROGRESS', period: 2 },
          awayTeam: { id: 'away-team' },
          homeTeam: { id: 'home-team' },
          situation: { lastPlay: 'Live play' },
        }}
      />
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchGameSummary).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fetchGameSummary).toHaveBeenCalledTimes(2);
  });
});