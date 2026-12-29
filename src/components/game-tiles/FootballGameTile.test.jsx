import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FootballGameTile from './FootballGameTile';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

const game = (situation, status = { type: 'STATUS_IN_PROGRESS', state: 'in', completed: false }) => ({
  id: 'fb1',
  league: 'nfl',
  date: '2026-12-20T18:00:00Z',
  status,
  awayTeam: { id: '1', name: 'Away', abbreviation: 'AWY', score: 7, logo: '' },
  homeTeam: { id: '2', name: 'Home', abbreviation: 'HOM', score: 3, logo: '' },
  situation,
});

const renderTile = (g) => render(<FootballGameTile game={g} index={0} />);

describe('FootballGameTile', () => {
  it('shows the down and distance and the ball marker for the team in possession', () => {
    const { container } = renderTile(game({ down: 2, distance: 7, possessionWhich: 'home', yardLine: 25, fieldSide: 'own' }));
    expect(container.querySelector('.down-display').textContent).toBe('2nd & 7');
    expect(container.querySelector('.ball-marker')).not.toBeNull();
  });

  it('shows only the halftime status at halftime, hiding stale field and possession data', () => {
    const { container } = renderTile(game({ down: 1, possessionWhich: 'home' }, { type: 'STATUS_HALFTIME', state: 'in', completed: false }));
    expect(container.querySelector('.compact-status').textContent).toBe('Halftime');
    expect(container.querySelector('.down-display')).toBeNull();
    expect(container.querySelector('.field-line')).not.toBeNull();
    expect(container.querySelector('.ball-marker')).toBeNull();
  });

  it('shows halftime status even when situation data is missing', () => {
    const { container } = renderTile(game(null, { type: 'STATUS_HALFTIME', state: 'in', completed: false }));
    expect(container.querySelector('.compact-status').textContent).toBe('Halftime');
    expect(container.querySelector('.field-line')).not.toBeNull();
    expect(container.querySelector('.ball-marker')).toBeNull();
  });

  it('keeps the field and replaces invalid down and distance with kickoff context', () => {
    const { container } = renderTile(game({
      down: -1,
      distance: -1,
      possessionWhich: 'home',
      yardLine: 50,
      fieldSide: 'own',
      lastPlay: {
        type: { text: 'Kickoff' },
        text: 'Kickoff returned for a touchback.'
      }
    }));

    expect(container.querySelector('.compact-status').textContent).toBe('Kickoff');
    expect(container.querySelector('.down-display')).toBeNull();
    expect(container.querySelector('.field-line')).not.toBeNull();
    expect(container.querySelector('.ball-marker')).toBeNull();
  });

  it('keeps the grass and shows a neutral label when no specific stoppage is known', () => {
    const { container } = renderTile(game({
      down: -1,
      distance: -1,
      possessionWhich: 'home',
      yardLine: 50,
      fieldSide: 'own'
    }));

    expect(container.querySelector('.compact-status').textContent).toBe('Between plays');
    expect(container.querySelector('.field-line')).not.toBeNull();
    expect(container.querySelector('.ball-marker')).toBeNull();
  });

  it.each([
    ['a touchdown', { type: { text: 'Rushing Touchdown' }, text: 'Player rushes for 1 yard, TOUCHDOWN' }, 'TD'],
    ['a made field goal', { type: { text: 'Field Goal Good' }, text: 'Kicker 26 yard field goal GOOD' }, 'FG'],
    ['a made field goal in ESPN play text', { type: { text: 'Field Goal' }, text: 'Kicker 26 yd FG GOOD' }, 'FG'],
  ])('labels %s above the grass without a ball', (_label, lastPlay, expected) => {
    const { container } = renderTile(game({
      down: -1,
      distance: -1,
      possessionWhich: 'home',
      yardLine: 50,
      fieldSide: 'own',
      lastPlay
    }));

    expect(container.querySelector('.compact-status').textContent).toBe(expected);
    expect(container.querySelector('.field-line')).not.toBeNull();
    expect(container.querySelector('.ball-marker')).toBeNull();
  });

  it('renders no football info without situation data', () => {
    const { container } = renderTile(game(null));
    expect(container.querySelector('.football-info')).toBeNull();
  });

  it('renders ESPN text as plain text, never as markup', () => {
    const hostile = '<img src=x onerror=alert(1)>"><script>alert(1)</script>';
    const { container } = renderTile(game({
      down: 1,
      distance: 10,
      downDistanceText: hostile,
      possessionWhich: 'away',
      yardLine: 30,
      fieldSide: 'own'
    }));
    expect(container.querySelector('.down-display').textContent).toBe(hostile);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it.each([
    ['a non-numeric yard line', { yardLine: 'abc' }],
    ['an enormous yard line', { yardLine: '9'.repeat(400) }],
    ['a negative yard line', { yardLine: '-40' }],
    ['an object as yard line', { yardLine: { a: 1 } }],
    ['an unknown field side', { yardLine: 20, fieldSide: '<script>' }],
  ])('hides the ball marker with %s', (_label, fields) => {
    const { container } = renderTile(game({ down: 1, distance: 10, possessionWhich: 'home', ...fields }));
    expect(container.querySelector('.ball-marker')).toBeNull();
    expect(container.querySelector('.compact-status')).not.toBeNull();
    expect(container.querySelector('.field-line')).not.toBeNull();
  });

  it.each([
    ['a string situation', 'in the red zone'],
    ['an array situation', []],
    ['a number situation', 42],
  ])('does not crash with %s', (_label, situation) => {
    expect(() => renderTile(game(situation))).not.toThrow();
  });
});
