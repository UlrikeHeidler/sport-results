import { describe, expect, it } from 'vitest';
import { getHockeyManpower } from './hockeyManpower';

const game = (status, extra = {}) => ({
  seasonType: { type: 2, slug: 'regular-season' },
  status: { type: 'STATUS_IN_PROGRESS', ...status },
  homeTeam: { id: 'car', abbreviation: 'CAR' },
  awayTeam: { id: 'tb', abbreviation: 'TB' },
  ...extra,
});

const penalty = (teamId, clock, penaltyMinutes = '2', penaltyType = 'Minor') => ({
  period: { number: 2 },
  clock: { displayValue: clock },
  type: { text: 'Penalty', penaltyMinutes, penaltyType },
  team: { id: teamId },
});

describe('getHockeyManpower', () => {
  it('estimates a power-play countdown and reports manpower', () => {
    const result = getHockeyManpower(
      [penalty('tb', '10:30')],
      game({ period: 2, displayClock: '8:30' }),
    );

    expect(result).toEqual({
      powerPlay: true,
      powerPlayTeamId: 'car',
      powerPlayTeam: 'CAR',
      timeRemaining: '1:00',
      manpower: '5-on-4',
    });
  });

  it('reports 4-on-4 without labeling a power play', () => {
    const result = getHockeyManpower(
      [penalty('tb', '10:00'), penalty('car', '10:00')],
      game({ period: 2, displayClock: '9:30' }),
    );

    expect(result).toMatchObject({ powerPlay: false, manpower: '4-on-4' });
    expect(result.timeRemaining).toBeNull();
  });

  it('does not reduce manpower for matching major penalties assessed at the same time', () => {
    expect(getHockeyManpower(
      [
        penalty('tb', '10:00', '5', 'Major'),
        penalty('car', '10:00', '5', 'Major'),
      ],
      game({ period: 2, displayClock: '9:30' }),
    )).toBeNull();
  });

  it('counts an additional penalty alongside coincidental major penalties', () => {
    expect(getHockeyManpower(
      [
        penalty('tb', '10:00', '5', 'Major'),
        penalty('car', '10:00', '5', 'Major'),
        penalty('tb', '10:00'),
      ],
      game({ period: 2, displayClock: '9:30' }),
    )).toMatchObject({
      powerPlay: true,
      powerPlayTeamId: 'car',
      timeRemaining: '1:30',
      manpower: '5-on-4',
    });
  });

  it('does not treat major penalties at different times as coincidental', () => {
    expect(getHockeyManpower(
      [
        penalty('tb', '10:00', '5', 'Major'),
        penalty('car', '9:59', '5', 'Major'),
      ],
      game({ period: 2, displayClock: '9:30' }),
    )).toMatchObject({ powerPlay: false, manpower: '4-on-4' });
  });

  it('reports a 4-on-3 power play when penalties overlap unevenly', () => {
    expect(getHockeyManpower(
      [
        penalty('tb', '10:00'),
        penalty('car', '10:30'),
        penalty('car', '10:45'),
      ],
      game({ period: 2, displayClock: '9:00' }),
    )).toMatchObject({
      powerPlay: true,
      powerPlayTeamId: 'tb',
      timeRemaining: '1:30',
      manpower: '4-on-3',
    });
  });

  it('reports regular-season overtime as 3-on-3', () => {
    expect(getHockeyManpower(
      [],
      game({ period: 4, displayClock: '4:00' }),
    )).toMatchObject({ powerPlay: false, manpower: '3-on-3' });
  });

  it('does not report a power play after the assessed time expires without another play', () => {
    expect(getHockeyManpower(
      [penalty('tb', '10:00')],
      game({ period: 2, displayClock: '7:59' }),
    )).toBeNull();
  });

  it('ends an eligible minor penalty on a power-play goal', () => {
    const goal = {
      period: { number: 2 },
      clock: { displayValue: '10:45' },
      type: { text: 'Goal' },
      scoringPlay: true,
      scoreValue: 1,
      team: { id: 'car' },
    };
    expect(getHockeyManpower(
      [penalty('tb', '10:00'), goal],
      game({ period: 2, displayClock: '9:14' }),
    )).toBeNull();
  });

  it('keeps the second half of a double minor after an early power-play goal', () => {
    const doubleMinor = penalty('tb', '10:00', '4', 'Double Minor');
    const goal = {
      period: { number: 2 },
      clock: { displayValue: '10:45' },
      type: { text: 'Goal' },
      scoringPlay: true,
      scoreValue: 1,
      team: { id: 'car' },
    };
    expect(getHockeyManpower(
      [doubleMinor, goal],
      game({ period: 2, displayClock: '9:14' }),
    )).toMatchObject({
      powerPlay: true,
      timeRemaining: '1:59',
      manpower: '5-on-4',
    });
  });

  it('ignores misconduct and penalty-shot assessments for manpower', () => {
    expect(getHockeyManpower(
      [penalty('tb', '10:30', '10', 'Misconduct')],
      game({ period: 2, displayClock: '8:30' }),
    )).toBeNull();
  });
});
