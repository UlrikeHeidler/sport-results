import { describe, it, expect } from 'vitest';
import { formatGameTime } from '../gamePresentation';

// Shared status builders
const status = (type, opts = {}) => ({
  type,
  completed: opts.completed ?? false,
  displayClock: opts.clock ?? '',
  period: opts.period ?? 1,
  ...opts
});

const liveStatus   = (clock, period, type = 'STATUS_IN_PROGRESS') => status(type, { clock, period });
const finalStatus  = () => status('STATUS_FINAL', { completed: true, clock: '', period: 0 });
const schedStatus  = () => status('STATUS_SCHEDULED');

// ─── penalty shootout ─────────────────────────────────────────────────────────

describe('formatGameTime — penalty shootout', () => {
  it('returns the sport-specific shootout label for STATUS_PENALTIES', () => {
    const s = liveStatus('90:00', 5, 'STATUS_PENALTIES');
    expect(formatGameTime(new Date(), s, 'bundesliga1')).toBe('Penalty Shootout');
  });

  it('uses hockey terminology for a hockey shootout', () => {
    const s = liveStatus('', 5, 'STATUS_SHOOTOUT');
    expect(formatGameTime(new Date(), s, 'nhl')).toBe('Shootout');
  });
});

// ─── extra time ───────────────────────────────────────────────────────────────

describe('formatGameTime — extra time', () => {
  it('names the current extra-time half during STATUS_EXTRA_TIME', () => {
    const s = liveStatus('105:00', 3, 'STATUS_EXTRA_TIME');
    const result = formatGameTime(new Date(), s, 'bundesliga1');
    expect(result).toContain('1st Extra Time');
  });

  it('uses the sport-specific overtime label during STATUS_OVERTIME', () => {
    const s = liveStatus('95:00', 3, 'STATUS_OVERTIME');
    const result = formatGameTime(new Date(), s, 'mls');
    expect(result).toContain('1st Extra Time');
  });
});

// ─── normal in-progress ───────────────────────────────────────────────────────

describe('formatGameTime — in-progress', () => {
  it('shows clock and hockey period during regular play', () => {
    const s = liveStatus('32:15', 2);
    const result = formatGameTime(new Date(), s, 'nhl');
    expect(result).toContain('32:15');
    expect(result).toContain('2nd Period');
  });

  it('labels NHL regular-season and playoff overtime from the game season type', () => {
    const status = liveStatus('4:32', 4);
    expect(formatGameTime(new Date(), status, 'nhl', { type: 2, slug: 'regular-season' }))
      .toBe('4:32 - Overtime');
    expect(formatGameTime(new Date(), status, 'nhl', { type: 3, slug: 'post-season' }))
      .toBe('4:32 - 1st Overtime');
  });

  it('returns "Live" when displayClock is empty', () => {
    const s = liveStatus('', 1);
    expect(formatGameTime(new Date(), s, 'nhl')).toBe('Live');
  });
});

// ─── final ────────────────────────────────────────────────────────────────────

describe('formatGameTime — final', () => {
  it('returns "Final" for completed games', () => {
    expect(formatGameTime(new Date(), finalStatus(), 'nhl')).toBe('Final');
  });
});

// ─── MLB-specific ─────────────────────────────────────────────────────────────

describe('formatGameTime — MLB', () => {
  it('returns empty string for live MLB games', () => {
    const s = liveStatus('2:15', 9);
    expect(formatGameTime(new Date(), s, 'mlb')).toBe('');
  });

  it('returns empty string for final MLB games', () => {
    expect(formatGameTime(new Date(), finalStatus(), 'mlb')).toBe('');
  });

  it('returns formatted time for scheduled MLB games', () => {
    const future = new Date();
    future.setHours(19, 5, 0, 0);
    const result = formatGameTime(future, schedStatus(), 'mlb');
    expect(result).toMatch(/\d+:\d{2}/);
  });
});

// ─── scheduled ────────────────────────────────────────────────────────────────

describe('formatGameTime — scheduled', () => {
  it('returns a formatted time string for scheduled games', () => {
    const future = new Date();
    future.setHours(19, 0, 0, 0);
    const result = formatGameTime(future, schedStatus(), 'nfl');
    expect(result).toMatch(/\d+:\d{2}/);
  });
});

describe('formatGameTime — break labels', () => {
  it('uses the sport-specific period label for hockey breaks', () => {
    const result = formatGameTime(new Date(), status('STATUS_END_PERIOD', { period: 2 }), 'nhl');
    expect(result).toBe('End of 2nd Period');
  });
});

// ─── missing or malformed status (third-party data) ───────────────────────────

describe('formatGameTime — missing or malformed status', () => {
  const when = new Date('2026-12-19T18:30:00Z');

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'STATUS_IN_PROGRESS'],
    ['a number', 7],
    ['an array', []],
    ['an object without a type', { displayClock: '12:00', period: 2 }],
    ['an object with a null type', { type: null, displayClock: '12:00' }],
    ['an object with an unknown type', { type: '<img src=x onerror=alert(1)>' }],
  ])('does not throw for %s and shows no live state', (_label, s) => {
    for (const league of ['nba', 'mlb', 'bundesliga1', '', null, undefined]) {
      const result = formatGameTime(when, s, league);
      expect(typeof result).toBe('string');
      expect(result).not.toMatch(/Period|Live|Penalty/);
    }
  });

  it.each([undefined, null, 'x', NaN, {}])(
    'shows the clock alone, not "Period %s", when the period is unusable',
    (period) => {
      expect(formatGameTime(when, { type: 'STATUS_IN_PROGRESS', displayClock: '5:00', period }, 'nba'))
        .toBe('5:00');
    },
  );

  it('shows the sport-specific period when it is a real number', () => {
    expect(formatGameTime(when, { type: 'STATUS_IN_PROGRESS', displayClock: '5:00', period: 3 }, 'nba'))
      .toBe('5:00 - 3rd Quarter');
  });

  it('shows "Live" for a live game without a clock', () => {
    expect(formatGameTime(when, { type: 'STATUS_IN_PROGRESS', displayClock: null }, 'nba')).toBe('Live');
  });
});
