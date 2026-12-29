import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HockeyRink, MARKER_CFG, classifyPlay, getMarkerUnit } from './HockeyRink';

const RINK_W = 443;

const withRinkWidth = (width) => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width });
};

afterEach(() => {
  delete HTMLElement.prototype.clientWidth;
});

const play = (text, extra = {}) => ({ id: text, type: { text }, coordinate: { x: 0, y: 0 }, ...extra });

describe('classifyPlay with the play types ESPN actually sends', () => {
  it.each([
    ['Shot', 'shot'],
    ['Shot on Goal', 'shot'],
    ['Missed', 'missed'],
    ['Missed Shot', 'missed'],
    ['Blocked', 'blocked'],
    ['Blocked Shot', 'blocked'],
    ['Hit', 'hit'],
    ['Giveaway', 'giveaway'],
    ['Takeaway', 'takeaway'],
    ['Face Off', 'faceoff'],
    ['Faceoff', 'faceoff'],
    ['Face-off', 'faceoff'],
    ['Stoppage', 'stoppage'],
    ['Goal', 'goal'],
    ['Period Start', 'other'],
  ])('"%s" is a %s', (text, kind) => {
    expect(classifyPlay({ type: { text } })).toBe(kind);
  });

  it('recognises a penalty by its minutes even though the type is the infraction name', () => {
    expect(classifyPlay({ type: { text: 'Tripping', penaltyMinutes: '2', penaltyType: 'Minor' } })).toBe('penalty');
    expect(classifyPlay({ type: { text: 'High sticking', penaltyType: 'Minor' } })).toBe('penalty');
    expect(classifyPlay({ type: { text: 'Penalty' } })).toBe('penalty');
    // Without penalty fields it is not guessed from the name
    expect(classifyPlay({ type: { text: 'Tripping' } })).toBe('other');
  });

  it('treats a scoring play as a goal whatever its type says', () => {
    expect(classifyPlay({ scoringPlay: true, type: { text: 'Shot' } })).toBe('goal');
  });

  it('does not throw on missing or hostile type data', () => {
    for (const bad of [{}, { type: null }, { type: { text: null } }, { type: { text: 42 } },
      { type: { text: '<img src=x onerror=alert(1)>' } }, { type: { text: 'x'.repeat(100000) } }]) {
      expect(() => classifyPlay(bad)).not.toThrow();
      expect(classifyPlay(bad)).toBe('other');
    }
  });
});

describe('getMarkerUnit', () => {
  it('converts a rendered width into SVG units per pixel', () => {
    expect(getMarkerUnit(443)).toBe(1);
    expect(getMarkerUnit(221.5)).toBe(2);
  });

  it('falls back to a sane default for unusable widths', () => {
    const fallback = getMarkerUnit(undefined);
    expect(fallback).toBeGreaterThan(0);
    for (const bad of [0, -5, NaN, Infinity, null, '300', {}]) {
      expect(getMarkerUnit(bad)).toBe(fallback);
    }
  });
});

describe('rink marker size matches the legend', () => {
  const plays = [
    play('Shot'),
    play('Hit'),
    play('Tripping', { type: { text: 'Tripping', penaltyMinutes: '2', penaltyType: 'Minor' } }),
    play('Giveaway'),
    play('Face Off'),
    play('Stoppage'),
  ];

  it.each([200, 270, 480])('draws markers at their legend size on a %ipx wide rink', (width) => {
    withRinkWidth(width);
    const { container } = render(<HockeyRink plays={plays} isLive />);
    const radiiInPixels = [...container.querySelectorAll('.hockey-rink-overlay circle:not([fill="transparent"])')]
      .map(circle => Number(circle.getAttribute('r')) * (width / RINK_W));

    expect(radiiInPixels).toHaveLength(6);
    // shot, hit, penalty, giveaway: 7px radius (14px dots); face-off, stoppage: 4.5px radius (9px dots)
    expect(radiiInPixels.map(value => Math.round(value * 100) / 100)).toEqual([7, 7, 7, 7, 4.5, 4.5]);
  });

  it('draws every legend dot at exactly its marker diameter', () => {
    const { container } = render(<HockeyRink plays={plays} isLive />);
    const dots = [...container.querySelectorAll('.rink-legend-dot')];
    const sizes = dots.map(dot => [dot.style.width, dot.style.height]);

    expect(sizes).toContainEqual([`${MARKER_CFG.shot.r * 2}px`, `${MARKER_CFG.shot.r * 2}px`]);
    expect(sizes).toContainEqual([`${MARKER_CFG.penalty.r * 2}px`, `${MARKER_CFG.penalty.r * 2}px`]);
    expect(sizes).toContainEqual([`${MARKER_CFG.faceoff.r * 2}px`, `${MARKER_CFG.faceoff.r * 2}px`]);
    expect(MARKER_CFG.faceoff.r).toBeLessThan(MARKER_CFG.shot.r);
  });

  it('distinguishes penalty markers from orange hit markers', () => {
    expect(MARKER_CFG.penalty.color).toBe('#e53e3e');
    expect(MARKER_CFG.penalty.color).not.toBe(MARKER_CFG.hit.color);
    expect(MARKER_CFG.penalty.r).toBe(MARKER_CFG.hit.r);
  });

  it('lists face-offs and stoppages in the legend', () => {
    const { container } = render(<HockeyRink plays={plays} isLive />);
    const labels = [...container.querySelectorAll('.rink-legend-item')].map(item => item.textContent);
    expect(labels).toContain('Face-off/Stoppage');
  });

  it('keeps the legend colour of face-offs and stoppages equal to their map markers', () => {
    expect(MARKER_CFG.stoppage.color).toBe(MARKER_CFG.faceoff.color);
    expect(MARKER_CFG.stoppage.r).toBe(MARKER_CFG.faceoff.r);
  });

  it('stays valid before the rink has been measured', () => {
    withRinkWidth(0);
    const { container } = render(<HockeyRink plays={plays} isLive />);
    for (const circle of container.querySelectorAll('.hockey-rink-overlay circle')) {
      expect(Number.isFinite(Number(circle.getAttribute('r')))).toBe(true);
      expect(Number(circle.getAttribute('r'))).toBeGreaterThan(0);
    }
  });
});
