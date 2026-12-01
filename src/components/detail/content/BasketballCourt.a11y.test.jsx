import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BasketballCourt } from './BasketballCourt';

const game = {
  league: 'NBA',
  homeTeam: { id: 'home', abbreviation: 'HOM' },
  awayTeam: { id: 'away', abbreviation: 'AWY' },
};

const plays = [
  {
    id: 'layup',
    team: { id: 'home' },
    shootingPlay: true,
    scoringPlay: true,
    scoreValue: 2,
    coordinate: { x: 25, y: 1 },
    period: { number: 1 },
    clock: { displayValue: '17:52' },
    type: { text: 'LayUpShot' },
    text: 'Player makes layup',
  },
  {
    id: 'miss',
    team: { id: 'away' },
    shootingPlay: true,
    coordinate: { x: 30, y: 12 },
    period: { number: 2 },
    clock: { displayValue: '3:10' },
    type: { text: 'Jump Shot' },
    text: 'Other misses jumper',
  },
  {
    id: 'foul',
    team: { id: 'home' },
    coordinate: { x: 20, y: 3 },
    period: { number: 2 },
    clock: { displayValue: '1:00' },
    type: { text: 'Personal Foul' },
    text: 'Player commits a foul',
  },
  {
    id: 'turnover',
    team: { id: 'away' },
    coordinate: { x: 10, y: 20 },
    period: { number: 3 },
    clock: { displayValue: '9:00' },
    type: { text: 'Bad Pass Turnover' },
    text: 'Player bad pass turnover',
  },
];

const setup = () => render(<BasketballCourt plays={plays} game={game} />);
const tooltip = () => document.body.querySelector('.court-tooltip');

describe('BasketballCourt accessibility', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('exposes every marker as a focusable button with a descriptive label', () => {
    setup();
    const buttons = screen.getAllByRole('button');

    expect(buttons).toHaveLength(4);
    buttons.forEach(button => expect(button).toHaveAttribute('tabindex', '0'));
    expect(screen.getByRole('button', { name: 'Q1 17:52, LayUpShot, Player makes layup' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Q2 3:10, Jump Shot, Other misses jumper' })).toBeInTheDocument();
  });

  it('uses the same readable free-throw label as the play list', () => {
    render(
      <BasketballCourt
        game={game}
        plays={[{
          id: 'ft',
          team: { id: 'home' },
          type: { text: 'MadeFreeThrow' },
          text: 'Player misses free throw 1 of 2',
          shootingPlay: true,
        }]}
      />
    );
    expect(screen.getByRole('button', { name: /Free Throw, Player misses free throw 1 of 2/ })).toBeInTheDocument();
  });

  it('shows the tooltip on keyboard focus and hides it on blur', () => {
    setup();
    const marker = screen.getByRole('button', { name: /LayUpShot/ });

    fireEvent.focus(marker);
    expect(tooltip()).not.toBeNull();
    expect(tooltip()).toHaveAttribute('role', 'tooltip');
    expect(tooltip()).toHaveTextContent('Player makes layup');

    fireEvent.blur(marker);
    expect(tooltip()).toBeNull();
  });

  it.each(['Enter', ' '])('opens the tooltip with the %j key', key => {
    setup();
    fireEvent.keyDown(screen.getByRole('button', { name: /Jump Shot/ }), { key });
    expect(tooltip()).toHaveTextContent('Other misses jumper');
  });

  it('closes the tooltip with Escape', () => {
    setup();
    const marker = screen.getByRole('button', { name: /LayUpShot/ });
    fireEvent.focus(marker);
    expect(tooltip()).not.toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(tooltip()).toBeNull();
  });

  it('closes the tooltip when tapping outside a marker but not when tapping a marker', () => {
    setup();
    const marker = screen.getByRole('button', { name: /LayUpShot/ });
    fireEvent.click(marker);
    expect(tooltip()).not.toBeNull();

    fireEvent.pointerDown(marker);
    expect(tooltip()).not.toBeNull();

    fireEvent.pointerDown(document.body);
    expect(tooltip()).toBeNull();
  });

  it('ignores the scroll that follows focusing a marker, but closes on a later scroll', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setup();
    fireEvent.focus(screen.getByRole('button', { name: /LayUpShot/ }));

    fireEvent.scroll(window);
    expect(tooltip()).not.toBeNull();

    vi.setSystemTime(Date.now() + 1000);
    fireEvent.scroll(window);
    expect(tooltip()).toBeNull();
  });

  it('labels the marker layer', () => {
    const { container } = setup();
    expect(container.querySelector('.bball-court-overlay')).toHaveAttribute('aria-label', 'Shot chart');
  });
});
