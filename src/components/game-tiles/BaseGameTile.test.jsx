import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';

describe('BaseGameTile power-play marker', () => {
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
        showTeamForm={false}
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
      <BaseGameTile game={game} colorCoding={false} showTeamForm={false} />
    );

    expect(container.querySelector('.team-logo-timeout-stack')).toBeNull();

    rerender(
      <BaseGameTile game={game} colorCoding={false} showTeamForm={false} isInDetailMode />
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
    const props = { game, colorCoding: false, showTeamForm: false, renderAdditionalInfo: additionalInfo };
    const { container, rerender } = render(<BaseGameTile {...props} isInDetailMode />);

    expect(container.querySelector('.additional-info-wrapper')).toBeNull();

    rerender(<BaseGameTile {...props} />);
    expect(container.querySelector('.additional-info-wrapper')).toBeInTheDocument();

    rerender(<BaseGameTile {...props} game={{ ...game, league: 'NFL' }} isInDetailMode />);
    expect(container.querySelector('.additional-info-wrapper')).toBeInTheDocument();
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
      <BaseGameTile game={finishedGame} colorCoding={false} showTeamForm={false} isPinned onTogglePin={onTogglePin} />
    );

    const mobilePinButton = container.querySelector('.pin-btn--mobile');
    expect(mobilePinButton).toHaveAttribute('title', 'Unpin game');
    expect(mobilePinButton.parentElement).toHaveClass('teams');
    fireEvent.click(mobilePinButton);
    expect(onTogglePin).toHaveBeenCalledOnce();

    rerender(
      <BaseGameTile game={finishedGame} colorCoding={false} showTeamForm={false} onTogglePin={onTogglePin} />
    );
    expect(screen.queryByTitle('Pin to top')).not.toBeInTheDocument();
  });
});