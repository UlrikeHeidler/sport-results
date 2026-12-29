import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';
import { fetchGameSummary } from '../../services/sportsApi';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));
vi.mock('../../services/sportsApi', () => ({ fetchGameSummary: vi.fn() }));

describe('BaseGameTile power-play marker', () => {
  it('adds a dark-mode backing when the loaded logo pixels are predominantly dark', () => {
    const team = { id: 'logo-team', name: 'Dark Logo Team', abbreviation: 'DRK', logo: '/dark.png' };
    const imageData = new Uint8ClampedArray(40 * 40 * 4);
    for (let index = 0; index < imageData.length; index += 4) {
      imageData[index + 3] = 255;
    }
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: imageData })),
    });

    render(
      <BaseGameTile
        game={{
          id: 'dark-logo',
          league: 'NHL',
          date: '2026-10-10T20:00:00Z',
          status: { type: 'STATUS_SCHEDULED', state: 'pre', completed: false },
          awayTeam: team,
          homeTeam: { id: 'other', name: 'Other Team', abbreviation: 'OTH', score: 0 },
        }}
        colorCoding={false}
      />
    );

    const logo = screen.getByRole('img', { name: `${team.name} logo` });
    expect(logo).not.toHaveClass('team-logo--dark-backing');
    Object.defineProperty(logo, 'naturalWidth', { configurable: true, value: 40 });
    Object.defineProperty(logo, 'naturalHeight', { configurable: true, value: 40 });
    fireEvent.load(logo);
    expect(logo).toHaveClass('team-logo--dark-backing');
    getContext.mockRestore();
  });

  it('does not add a backing when the loaded logo pixels are light', () => {
    const team = { id: 'logo-team', name: 'Light Logo Team', abbreviation: 'LGT', logo: '/light.png' };
    const imageData = new Uint8ClampedArray(40 * 40 * 4);
    for (let index = 0; index < imageData.length; index += 4) {
      imageData[index] = 255;
      imageData[index + 1] = 255;
      imageData[index + 2] = 255;
      imageData[index + 3] = 255;
    }
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: imageData })),
    });

    render(
      <BaseGameTile
        game={{
          id: 'light-logo',
          league: 'NHL',
          date: '2026-10-10T20:00:00Z',
          status: { type: 'STATUS_SCHEDULED', state: 'pre', completed: false },
          awayTeam: team,
          homeTeam: { id: 'other', name: 'Other Team', abbreviation: 'OTH', score: 0 },
        }}
        colorCoding={false}
      />
    );

    const logo = screen.getByRole('img', { name: `${team.name} logo` });
    Object.defineProperty(logo, 'naturalWidth', { configurable: true, value: 40 });
    Object.defineProperty(logo, 'naturalHeight', { configurable: true, value: 40 });
    fireEvent.load(logo);
    expect(logo).not.toHaveClass('team-logo--dark-backing');
    getContext.mockRestore();
  });

  it.each(['away', 'home'])('places the %s PP badge directly below its logo', side => {
    const awayTeam = { id: 'away-id', name: 'Away Team', abbreviation: 'AWY', score: 1, logo: '/away.png' };
    const homeTeam = { id: 'home-id', name: 'Home Team', abbreviation: 'HOM', score: 2, logo: '/home.png' };
    const powerPlayTeam = side === 'away' ? awayTeam : homeTeam;

    render(
      <BaseGameTile
        game={{
          id: 'hockey-game',
          league: 'NHL',
          date: '2026-10-10T20:00:00Z',
          status: { type: 'STATUS_IN_PROGRESS', state: 'in', completed: false },
          awayTeam,
          homeTeam,
        }}
        colorCoding={false}
        powerPlayTeamId={powerPlayTeam.id}
      />
    );

    const logo = screen.getByRole('img', { name: `${powerPlayTeam.name} logo` });
    const marker = screen.getByRole('status', { name: `Power play for ${powerPlayTeam.name}` });

    expect(logo.parentElement).toHaveClass('team-logo-pp-stack');
    expect(marker.parentElement).toBe(logo.parentElement);
    expect(Array.from(logo.parentElement.children)).toEqual([logo, marker]);
  });

  it('shows basketball timeouts beneath team logos only in detail mode', () => {
    const game = {
      id: 'basketball-game',
      league: 'NBA',
      date: '2026-10-10T20:00:00Z',
      status: { type: 'STATUS_IN_PROGRESS', state: 'in', completed: false },
      awayTeam: {
        id: 'away-id',
        name: 'Away Team',
        abbreviation: 'AWY',
        score: 1,
        logo: '/away.png',
        timeoutsRemaining: 2,
        timeoutTotal: 7,
      },
      homeTeam: {
        id: 'home-id',
        name: 'Home Team',
        abbreviation: 'HOM',
        score: 2,
        logo: '/home.png',
        timeoutsRemaining: 0,
        timeoutTotal: 7,
      },
    };
    const { container, rerender } = render(
      <BaseGameTile game={game} colorCoding={false} />
    );

    expect(container.querySelector('.team-logo-timeout-stack')).toBeNull();

    rerender(
      <BaseGameTile game={game} colorCoding={false} isInDetailMode />
    );

    const awayTimeouts = screen.getByRole('img', { name: 'AWY has 2 of 7 timeouts remaining' });
    const homeTimeouts = screen.getByRole('img', { name: 'HOM has 0 of 7 timeouts remaining' });
    expect(awayTimeouts).toHaveClass('basketball-timeouts');
    expect(awayTimeouts.querySelectorAll('.timeout-circle')).toHaveLength(7);
    expect(awayTimeouts.querySelectorAll('.timeout-circle.available')).toHaveLength(2);
    expect(awayTimeouts.querySelectorAll('.timeout-circle.taken')).toHaveLength(5);
    expect(homeTimeouts).toHaveClass('basketball-timeouts');
    expect(homeTimeouts.querySelectorAll('.timeout-circle')).toHaveLength(7);
    expect(homeTimeouts.querySelectorAll('.timeout-circle.taken')).toHaveLength(7);
    expect(awayTimeouts.parentElement).toHaveClass('team-logo-timeout-stack');
  });

  it('uses the supplied overtime timeout allowance for football', () => {
    const game = {
      id: 'football-overtime',
      league: 'NFL',
      date: '2026-10-10T20:00:00Z',
      status: { type: 'STATUS_OVERTIME', state: 'in', completed: false, period: 5 },
      awayTeam: {
        id: 'away-id',
        name: 'Away Team',
        abbreviation: 'AWY',
        score: 1,
        logo: '/away.png',
        timeoutsRemaining: 1,
        timeoutTotal: 2,
      },
      homeTeam: {
        id: 'home-id',
        name: 'Home Team',
        abbreviation: 'HOM',
        score: 2,
        logo: '/home.png',
        timeoutsRemaining: 0,
        timeoutTotal: 2,
      },
    };

    render(<BaseGameTile game={game} colorCoding={false} isInDetailMode />);

    expect(screen.getByRole('img', { name: 'AWY has 1 of 2 timeouts remaining' })
      .querySelectorAll('.timeout-circle')).toHaveLength(2);
    expect(screen.getByRole('img', { name: 'HOM has 0 of 2 timeouts remaining' })
      .querySelectorAll('.timeout-circle')).toHaveLength(2);
  });

  it('hides additional info only for hockey tiles in detail mode', () => {
    const game = {
      id: 'hockey-game',
      league: 'NHL',
      date: '2026-10-10T20:00:00Z',
      status: { type: 'STATUS_IN_PROGRESS', state: 'in', completed: false },
      awayTeam: { id: 'away-id', name: 'Away Team', abbreviation: 'AWY', score: 1 },
      homeTeam: { id: 'home-id', name: 'Home Team', abbreviation: 'HOM', score: 2 },
    };
    const additionalInfo = () => <div data-testid="additional-info">Hockey last play</div>;
    const props = { game, colorCoding: false, renderAdditionalInfo: additionalInfo };
    const { container, rerender } = render(<BaseGameTile {...props} isInDetailMode />);

    expect(container.querySelector('.additional-info-wrapper')).toBeNull();

    rerender(<BaseGameTile {...props} />);
    expect(container.querySelector('.additional-info-wrapper')).toBeInTheDocument();

    rerender(<BaseGameTile {...props} game={{ ...game, league: 'NFL' }} isInDetailMode />);
    expect(container.querySelector('.additional-info-wrapper')).toBeInTheDocument();
  });

  it('renders an optional estimate in the shared game-time field', () => {
    const { container } = render(
      <BaseGameTile
        game={{
          id: 'hockey-intermission',
          league: 'NHL',
          date: '2026-12-29T01:00:00Z',
          seasonType: { type: 2, slug: 'regular-season' },
          status: { type: 'STATUS_END_PERIOD', period: 2, completed: false },
          awayTeam: { id: 'away-id', name: 'Away Team', abbreviation: 'AWY', score: 1 },
          homeTeam: { id: 'home-id', name: 'Home Team', abbreviation: 'HOM', score: 2 },
        }}
        gameTimeEstimate="3rd Period starting in ~12 min"
        colorCoding={false}
      />
    );

    expect(container.querySelector('.game-time')).toHaveTextContent('3rd Period starting in ~12 min');
  });

  it('shows game-time detail only in detail mode', () => {
    const game = {
      id: 'hockey-game',
      league: 'NHL',
      date: '2026-10-10T20:00:00Z',
      status: { type: 'STATUS_IN_PROGRESS', state: 'in', period: 1, displayClock: '9:28', completed: false },
      awayTeam: { id: 'away-id', name: 'Away Team', abbreviation: 'AWY', score: 1 },
      homeTeam: { id: 'home-id', name: 'Home Team', abbreviation: 'HOM', score: 2 },
    };
    const props = { game, gameTimeDetail: 'AWY PP · ~1:00 · 5-on-4', colorCoding: false };
    const { container, rerender } = render(<BaseGameTile {...props} />);

    expect(container.querySelector('.game-time-detail')).toBeNull();
    rerender(<BaseGameTile {...props} isInDetailMode />);
    expect(container.querySelector('.game-time')).toHaveTextContent('9:28');
    expect(container.querySelector('.game-time-detail')).toHaveTextContent('AWY PP · ~1:00 · 5-on-4');
  });

  it('estimates a live basketball halftime from the period-end play', async () => {
    vi.mocked(fetchGameSummary).mockResolvedValueOnce({
      plays: [{
        period: { number: 2 },
        type: { text: 'End Period' },
        wallclock: new Date().toISOString(),
      }],
    });
    const game = {
      id: 'nba-halftime',
      league: 'NBA',
      date: '2026-10-10T20:00:00Z',
      seasonType: { type: 2, slug: 'regular-season' },
      status: { type: 'STATUS_HALFTIME', period: 2, completed: false },
      awayTeam: { id: 'away-id', name: 'Away Team', abbreviation: 'AWY', score: 1 },
      homeTeam: { id: 'home-id', name: 'Home Team', abbreviation: 'HOM', score: 2 },
    };

    render(<BaseGameTile game={game} colorCoding={false} />);

    expect(await screen.findByText('3rd Quarter starting in ~15 min')).toBeInTheDocument();
    expect(fetchGameSummary).toHaveBeenCalledWith('nba', 'nba-halftime', expect.any(Object));
  });
});

describe('OpenLigaDB team names', () => {
  it.each(['BL3', 'DEL', 'DEL2'])('hides inline team names and exposes them on %s logos', league => {
    const game = {
      id: 'openliga-game',
      league,
      date: '2026-10-10T20:00:00Z',
      status: { type: 'STATUS_FINAL', state: 'post', completed: true },
      awayTeam: { id: 'away-id', name: 'Team One Long Name', abbreviation: 'Team One Long Name', score: 1, logo: '/away.png' },
      homeTeam: { id: 'home-id', name: 'Team Two Long Name', abbreviation: 'Team Two Long Name', score: 2, logo: '/home.png' },
    };

    render(<BaseGameTile game={game} colorCoding={false} />);

    expect(screen.queryByText('Team One Long Name')).not.toBeInTheDocument();
    expect(screen.queryByText('Team Two Long Name')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Team One Long Name logo' })).toHaveAttribute(
      'title',
      'Team One Long Name'
    );
    expect(screen.getByRole('img', { name: 'Team Two Long Name logo' })).toHaveAttribute(
      'title',
      'Team Two Long Name'
    );
  });
});

describe('BaseGameTile ESPN standings badge', () => {
  const game = {
    id: 'nba-game',
    league: 'NBA',
    date: '2026-10-10T20:00:00Z',
    status: { type: 'STATUS_SCHEDULED', state: 'pre', completed: false },
    awayTeam: { id: 'away-id', name: 'Away Team', score: 0 },
    homeTeam: { id: 'home-id', name: 'Home Team', score: 0 },
  };

  it.each([
    'NBA', 'NFL', 'NHL', 'BUNDESLIGA1', 'BUNDESLIGA2', 'MLS', 'UCL', 'FIFA_WORLD',
    'FBS', 'FCS', 'NCAAM', 'NCAAW',
  ])('opens the standings popup for %s when its league badge is clicked', async league => {
    render(
      <BaseGameTile
        game={{ ...game, league }}
        colorCoding={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: `View ${league} standings` }));

    expect(await screen.findByRole('dialog', { name: 'Standings' })).toBeInTheDocument();
  });

  it('leaves leagues outside the ESPN standings configuration non-interactive', () => {
    render(
      <BaseGameTile
        game={{ ...game, id: 'bl3-game', league: 'BL3' }}
        colorCoding={false}
      />
    );

    expect(screen.getByText('BL3').tagName).toBe('SPAN');
    expect(screen.queryByRole('button', { name: 'View BL3 standings' })).not.toBeInTheDocument();
  });
});

describe('OpenLigaDB pending results display', () => {
  it('shows dashes and the pending-results label instead of kickoff time', () => {
    const game = {
      id: 'pending-game',
      league: 'DEL2',
      date: new Date('2026-10-10T20:00:00Z'),
      status: {
        type: 'STATUS_FINAL',
        completed: true,
        resultsPending: true,
        shortDetail: 'pending results',
      },
      awayTeam: { id: 'away-id', name: 'Away', abbreviation: 'Away', score: '-', logo: '/away.png' },
      homeTeam: { id: 'home-id', name: 'Home', abbreviation: 'Home', score: '-', logo: '/home.png' },
    };

    const { container } = render(
      <BaseGameTile
        game={game}
        colorCoding={false}
        renderAdditionalInfo={() => <div data-testid="additional-info">League detail</div>}
      />
    );

    expect(screen.getAllByText('-')).toHaveLength(2);
    expect(screen.getByText('pending results')).toBeInTheDocument();
    expect(screen.queryByText(/8:00 PM/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('additional-info')).not.toBeInTheDocument();
    expect(container.querySelector('.additional-info-wrapper')).toBeNull();
  });
});

describe('OpenLigaDB additional info', () => {
  it.each(['DEL', 'DEL2'])('hides additional info for %s in every game state', league => {
    const additionalInfo = () => <div data-testid="additional-info">League detail</div>;
    const baseGame = {
      id: `${league}-game`,
      league,
      date: new Date('2026-10-10T20:00:00Z'),
      awayTeam: { id: 'away-id', name: 'Away', abbreviation: 'Away', score: 0 },
      homeTeam: { id: 'home-id', name: 'Home', abbreviation: 'Home', score: 0 },
    };
    const { container, rerender } = render(
      <BaseGameTile
        game={{ ...baseGame, status: { type: 'STATUS_SCHEDULED', completed: false } }}
        colorCoding={false}
        renderAdditionalInfo={additionalInfo}
      />
    );

    for (const status of [
      { type: 'STATUS_SCHEDULED', completed: false },
      { type: 'STATUS_IN_PROGRESS', completed: false },
      { type: 'STATUS_FINAL', completed: true },
    ]) {
      rerender(
        <BaseGameTile
          game={{ ...baseGame, status }}
          colorCoding={false}
          renderAdditionalInfo={additionalInfo}
        />
      );

      expect(container.querySelector('.additional-info-wrapper')).toBeNull();
      expect(screen.queryByTestId('additional-info')).not.toBeInTheDocument();
    }
  });

  it('allows the BL3 soccer scorer info wrapper', () => {
    const game = {
      id: 'BL3-game',
      league: 'BL3',
      date: new Date('2026-10-10T20:00:00Z'),
      status: { type: 'STATUS_FINAL', completed: true },
      goals: [{ team: 'home-id', type: { text: 'Goal' }, minute: "10'", description: 'Scorer' }],
      awayTeam: { id: 'away-id', name: 'Away', abbreviation: 'Away', score: 0 },
      homeTeam: { id: 'home-id', name: 'Home', abbreviation: 'Home', score: 1 },
    };

    const { container } = render(
      <BaseGameTile
        game={game}
        colorCoding={false}
        renderAdditionalInfo={() => <div data-testid="additional-info">Goal scorer</div>}
      />
    );

    expect(container.querySelector('.additional-info-wrapper')).toBeInTheDocument();
    expect(screen.getByTestId('additional-info')).toHaveTextContent('Goal scorer');
  });

  it.each([
    ['live', { type: 'STATUS_IN_PROGRESS', completed: false }],
    ['finished', { type: 'STATUS_FINAL', completed: true }],
  ])('hides BL3 additional info when a %s game has no goals', (_state, status) => {
    const game = {
      id: 'BL3-game-no-goals',
      league: 'BL3',
      date: new Date('2026-10-10T20:00:00Z'),
      status,
      goals: [],
      awayTeam: { id: 'away-id', name: 'Away', abbreviation: 'Away', score: 0 },
      homeTeam: { id: 'home-id', name: 'Home', abbreviation: 'Home', score: 0 },
    };

    const { container } = render(
      <BaseGameTile
        game={game}
        colorCoding={false}
        renderAdditionalInfo={() => <div data-testid="additional-info">Goal scorer</div>}
      />
    );

    expect(container.querySelector('.additional-info-wrapper')).toBeNull();
    expect(screen.queryByTestId('additional-info')).not.toBeInTheDocument();
  });
});

describe('BaseGameTile pin button', () => {
  const finishedGame = {
    id: 'finished-game',
    league: 'MLB',
    date: '2026-10-10T20:00:00Z',
    status: { type: 'STATUS_FINAL', state: 'post', completed: true },
    awayTeam: { id: 'away-id', name: 'Away Team', abbreviation: 'AWY', score: 1 },
    homeTeam: { id: 'home-id', name: 'Home Team', abbreviation: 'HOM', score: 2 },
  };

  it('lets a finished pinned game be unpinned, but hides the button after unpinning', () => {
    const onTogglePin = vi.fn();
    const { container, rerender } = render(
      <BaseGameTile game={finishedGame} colorCoding={false} isPinned onTogglePin={onTogglePin} />
    );

    const mobilePinButton = container.querySelector('.pin-btn--mobile');
    expect(mobilePinButton).toHaveAttribute('title', 'Unpin game');
    expect(mobilePinButton.parentElement).toHaveClass('teams');
    fireEvent.click(mobilePinButton);
    expect(onTogglePin).toHaveBeenCalledOnce();

    rerender(
      <BaseGameTile game={finishedGame} colorCoding={false} onTogglePin={onTogglePin} />
    );
    expect(screen.queryByTitle('Pin to top')).not.toBeInTheDocument();
  });
});