import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  default as FootballDetailContent,
  getDriveFieldPosition,
  isNonScrimmagePlay
} from './FootballDetailContent';

// Away team drives left-to-right: field position = 100 - yardsToEndzone, SVG x = 10 + position.
const homeTeam = { id: 'home-id', abbreviation: 'HOM' };
const awayTeam = { id: 'away-id', abbreviation: 'AWY' };

const rush = (from, to) => ({
  type: { text: 'Rush' },
  start: { yardsToEndzone: from, team: { id: 'away-id' } },
  end: { yardsToEndzone: to, team: { id: 'away-id' } },
  statYardage: from - to
});

const renderDrive = (plays, start = { text: 'AWY 31' }) => render(
  <FootballDetailContent
    game={{ league: 'FBS', status: { type: 'STATUS_IN_PROGRESS', state: 'in' }, homeTeam, awayTeam }}
    data={{
      header: { competitions: [{ status: { type: { state: 'in' } } }] },
      boxscore: { teams: [
        { homeAway: 'away', team: awayTeam },
        { homeAway: 'home', team: homeTeam }
      ] },
      drives: { current: { team: awayTeam, start, plays } }
    }}
  />
);

const kickoff = {
  type: { text: 'Kickoff' },
  start: { yardsToEndzone: 65, team: { id: 'home-id' } },
  end: { yardsToEndzone: 69, team: { id: 'away-id' } }
};

describe('football drive line while play is halted or between drives', () => {
  it('does not draw the opening kickoff as a red play across the field', () => {
    const { container } = renderDrive([kickoff]);
    const driveLine = container.querySelector('.drive-play-line');

    expect(container.querySelector('.last-play-line')).toBeNull();
    expect(driveLine.getAttribute('stroke')).toBe('white');
    expect(driveLine.getAttribute('x1')).toBe('41');
    expect(driveLine.getAttribute('x2')).toBe('41');
  });

  it('starts the drive line at the first snap, not at the kickoff', () => {
    const { container } = renderDrive([kickoff, rush(69, 58), rush(58, 55)]);

    expect(container.querySelector('.drive-play-line').getAttribute('x1')).toBe('41');
    expect(container.querySelector('.last-play-line').getAttribute('x1')).toBe('52');
    expect(container.querySelector('.last-play-line').getAttribute('x2')).toBe('55');
    expect(container.querySelector('.last-play-line').getAttribute('stroke')).toBe('white');
  });

  it.each([
    ['End Period', { yardsToEndzone: 0 }],
    ['End of Half', { yardsToEndzone: 0 }],
    ['End of Game', { yardsToEndzone: 0 }],
    ['Start of Period', { yardsToEndzone: 0 }],
    ['Two-minute Warning', { yardsToEndzone: 0 }],
    ['Official Timeout', { yardsToEndzone: 0 }],
    ['Field Goal Good', { yardsToEndzone: 65 }],
    ['Extra Point Good', { yardsToEndzone: 65 }],
    ['Punt', { yardsToEndzone: 87 }],
  ])('ignores a "%s" event with a bogus position', (typeText, bogusEnd) => {
    const { container } = renderDrive([
      rush(69, 60),
      { type: { text: typeText }, start: { yardsToEndzone: 0, team: { id: 'away-id' } }, end: { ...bogusEnd, team: { id: 'away-id' } } }
    ]);

    // Still ends at the last real snap: 69 -> 60 is position 31 -> 40, x 41 -> 50
    expect(container.querySelector('.last-play-line').getAttribute('x1')).toBe('41');
    expect(container.querySelector('.last-play-line').getAttribute('x2')).toBe('50');
    expect(container.querySelector('.last-play-line').getAttribute('stroke')).toBe('white');
    expect(container.querySelector('.drive-play-line').getAttribute('stroke')).toBe('white');
  });

  it('still draws a real loss of yards in red', () => {
    const { container } = renderDrive([rush(69, 60), rush(60, 66)]);
    expect(container.querySelector('.last-play-line').getAttribute('stroke')).toBe('#ef4444');
  });

  it('does not fall back to a default start when the drive start label cannot be matched', () => {
    // ESPN sometimes labels the start with a different abbreviation than the team list
    const { container } = renderDrive([rush(55, 45)], { text: 'ZZZ 31' });
    expect(container.querySelector('.drive-play-line').getAttribute('x1')).toBe('55');
  });

  it('survives hostile play and drive data without producing invalid coordinates', () => {
    const hostile = [
      { type: { text: '<img src=x onerror=alert(1)>' }, text: '"><script>', start: { yardsToEndzone: 'x'.repeat(10000) }, end: {} },
      { type: null, start: null, end: null },
      { start: { yardsToEndzone: '' }, end: { yardsToEndzone: {} } },
      null,
    ].filter(Boolean);
    const { container } = renderDrive([...hostile, rush(69, 60)], { text: '<script>alert(1)</script> 31' });

    for (const selector of ['.drive-play-line', '.last-play-line']) {
      const line = container.querySelector(selector);
      for (const attr of ['x1', 'x2']) {
        expect(Number.isFinite(Number(line.getAttribute(attr)))).toBe(true);
      }
    }
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
});

describe('getDriveFieldPosition with unusable yardsToEndzone', () => {
  it.each(['', '   ', 'abc', NaN, Infinity, {}, [], true])(
    'does not turn %j into a goal-line position',
    (bad) => {
      expect(getDriveFieldPosition({ yardsToEndzone: bad }, false, awayTeam, homeTeam, awayTeam)).toBeNull();
      // Falls through to the text label instead of treating the blank as 0 yards
      expect(getDriveFieldPosition({ yardsToEndzone: bad, text: 'Own 20' }, false, awayTeam, homeTeam, awayTeam)).toBe(20);
    }
  );

  it('still accepts numeric strings and a genuine 0', () => {
    expect(getDriveFieldPosition({ yardsToEndzone: '30' }, false, awayTeam, homeTeam, awayTeam)).toBe(70);
    expect(getDriveFieldPosition({ yardsToEndzone: 0 }, false, awayTeam, homeTeam, awayTeam)).toBe(100);
  });
});

describe('isNonScrimmagePlay', () => {
  it.each([
    'Kickoff', 'Onside Kick', 'Punt', 'Punt Return', 'Field Goal Good', 'Field Goal Missed', 'Extra Point Good',
    'Two-Point Pass', 'End Period', 'End of Half', 'End of Game', 'End of Regulation', 'Start of Period',
    'Coin Toss', 'Two-minute Warning', 'Timeout', 'Official Timeout'
  ])('treats "%s" as a non-scrimmage event', (type) => {
    expect(isNonScrimmagePlay({ type: { text: type } })).toBe(true);
  });

  it.each([
    'Rush', 'Rushing Touchdown', 'Pass Reception', 'Pass Incompletion', 'Passing Touchdown', 'Sack', 'Penalty',
    'Fumble Recovery (Own)', 'Pass Interception Return'
  ])('keeps "%s" as a real play', (type) => {
    expect(isNonScrimmagePlay({ type: { text: type } })).toBe(false);
  });

  it('does not throw on missing or hostile type text', () => {
    for (const play of [null, undefined, {}, { type: null }, { type: { text: 42 } }, { type: { text: 'a'.repeat(100000) } },
      { type: { text: '<img src=x onerror=alert(1)>' } }]) {
      expect(() => isNonScrimmagePlay(play)).not.toThrow();
      expect(isNonScrimmagePlay(play)).toBe(false);
    }
  });
});
