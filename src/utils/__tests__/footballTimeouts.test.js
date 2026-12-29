import { describe, expect, it } from 'vitest';
import { getFootballTimeoutTotal, getFootballTimeoutsRemaining } from '../footballTimeouts';

const game = {
  league: 'nfl',
  status: { period: 4 },
  homeTeam: { id: 'home' },
  awayTeam: { id: 'away' }
};

const timeout = (period, teamId, type = 'Timeout') => ({
  period: { number: period },
  type: { text: type },
  teamParticipants: [
    { id: teamId, timeout: true },
    { id: teamId === 'home' ? 'away' : 'home' }
  ]
});

describe('getFootballTimeoutsRemaining', () => {
  it('counts team timeouts only in the current half', () => {
    const summary = {
      header: { competitions: [{ status: { period: 4, type: { state: 'in' } } }] },
      plays: [
        timeout(1, 'home'),
        timeout(2, 'away'),
        timeout(3, 'home'),
        timeout(4, 'home'),
        timeout(4, 'away', 'Official Timeout')
      ]
    };

    expect(getFootballTimeoutsRemaining(summary, game)).toEqual({ home: 1, away: 3 });
  });

  it('counts team timeouts from current and previous drive plays', () => {
    const gameInSecondQuarter = { ...game, status: { period: 2 } };
    const summary = {
      header: { competitions: [{ status: { period: 2, type: { state: 'in' } } }] },
      drives: {
        previous: [{ plays: [timeout(1, 'home')] }],
        current: {
          plays: [
            timeout(2, 'away'),
            timeout(2, 'home', 'Official Timeout')
          ]
        }
      }
    };

    expect(getFootballTimeoutsRemaining(summary, gameInSecondQuarter)).toEqual({ home: 2, away: 2 });
  });

  it('starts with all regulation timeouts before kickoff', () => {
    expect(getFootballTimeoutsRemaining({
      header: { competitions: [{ status: { period: 0, type: { state: 'pre' } } }] },
      plays: []
    }, game)).toEqual({ home: 3, away: 3 });
  });

  it('uses the overtime timeout allowance', () => {
    const overtimeGame = { ...game, status: { period: 5 } };
    const summary = {
      header: { competitions: [{ status: { period: 5, type: { state: 'in' } } }] },
      plays: [timeout(4, 'home'), timeout(5, 'home')]
    };

    expect(getFootballTimeoutsRemaining(summary, overtimeGame)).toEqual({ home: 1, away: 2 });
  });

  it('counts only timeouts from the current overtime period', () => {
    const secondOvertimeGame = { ...game, status: { period: 6 } };
    const summary = {
      header: { competitions: [{ status: { period: 6, type: { state: 'in' } } }] },
      plays: [
        timeout(5, 'home'),
        timeout(5, 'home'),
        timeout(6, 'home'),
        timeout(6, 'away')
      ]
    };

    expect(getFootballTimeoutsRemaining(summary, secondOvertimeGame)).toEqual({ home: 1, away: 1 });
  });

  it('counts a timeout charged for an unsuccessful challenge', () => {
    const challengePlay = {
      period: { number: 1 },
      type: { text: 'Pass Reception' },
      text: 'C.Beck pass deep left to T.McBride ran out at NO 41 for 16 yards. New Orleans challenged the pass completion ruling, and the play was Upheld. The ruling on the field stands. (Timeout #1.)',
      teamParticipants: [{ id: 'away' }, { id: 'home' }]
    };
    const summary = {
      header: {
        competitions: [{
          status: { period: 1, type: { state: 'in' } },
          competitors: [
            { homeAway: 'home', id: 'home', team: { location: 'Arizona', name: 'Cardinals' } },
            { homeAway: 'away', id: 'away', team: { location: 'New Orleans', name: 'Saints' } }
          ]
        }]
      },
      plays: [challengePlay]
    };

    expect(getFootballTimeoutsRemaining(summary, game)).toEqual({ home: 3, away: 2 });
  });

  it('counts a challenge timeout once when ESPN repeats its play across drives', () => {
    const challengePlay = {
      id: '401873155204',
      period: { number: 1 },
      type: { text: 'Pass Reception' },
      text: 'J.Goff pass short left to J.Williams. New York Giants challenged the pass completion ruling, and the play was Upheld. The ruling on the field stands. (Timeout #1.)',
      teamParticipants: [{ id: 'home' }, { id: 'away' }]
    };
    const summary = {
      header: {
        competitions: [{
          status: { period: 1, type: { state: 'in' } },
          competitors: [
            { homeAway: 'home', id: 'home', team: { displayName: 'Detroit Lions' } },
            { homeAway: 'away', id: 'away', team: { displayName: 'New York Giants' } }
          ]
        }]
      },
      drives: {
        previous: [{ plays: [challengePlay] }],
        current: { plays: [challengePlay] }
      }
    };

    expect(getFootballTimeoutsRemaining(summary, game)).toEqual({ home: 3, away: 2 });
  });

  it('does not count a successful challenge without a charged-timeout marker', () => {
    const summary = {
      header: {
        competitions: [{
          status: { period: 4, type: { state: 'in' } },
          competitors: [
            { homeAway: 'home', id: 'home', team: { location: 'Arizona', name: 'Cardinals' } },
            { homeAway: 'away', id: 'away', team: { location: 'New Orleans', name: 'Saints' } }
          ]
        }]
      },
      plays: [{
        period: { number: 4 },
        type: { text: 'Pass Reception' },
        text: 'New Orleans challenged the pass completion ruling, and the play was Reversed.',
        teamParticipants: [{ id: 'away' }, { id: 'home' }]
      }]
    };

    expect(getFootballTimeoutsRemaining(summary, game)).toEqual({ home: 3, away: 3 });
  });
});

describe('getFootballTimeoutTotal', () => {
  it.each([
    ['nfl', 4, 3],
    ['nfl', 5, 2],
    ['nfl', 6, 2],
    ['fbs', 4, 3],
    ['fbs', 5, 1],
    ['fbs', 6, 1],
  ])('%s period %i has an allowance of %i timeouts', (league, period, total) => {
    expect(getFootballTimeoutTotal(league, period)).toBe(total);
  });
});

describe("getFootballTimeoutsRemaining with malformed ESPN data", () => {
  const live = (extra) => ({
    header: { competitions: [{ status: { period: 4, type: { state: "in" } } }] },
    ...extra
  });
  const FULL = { home: 3, away: 3 };

  it.each([
    ["null plays", [null, undefined, 7, "x", [], timeout(4, "home")]],
    ["a play with a null type and period", [{ type: null, period: null }, timeout(4, "home")]],
  ])("skips unusable entries in plays: %s", (_label, plays) => {
    expect(getFootballTimeoutsRemaining(live({ plays }), game)).toEqual({ home: 2, away: 3 });
  });

  it.each([
    ["null", null],
    ["a string", "x"],
    ["an object", { a: 1 }],
    ["a number", 3],
  ])("ignores teamParticipants that are %s", (_label, teamParticipants) => {
    const play = { ...timeout(4, "home"), teamParticipants };
    expect(getFootballTimeoutsRemaining(live({ plays: [play, timeout(4, "away")] }), game)).toEqual({ home: 3, away: 2 });
  });

  it("skips null participants and ones without an id", () => {
    const play = { ...timeout(4, "home"), teamParticipants: [null, undefined, "x", {}, { timeout: true }, { id: "home", timeout: true }] };
    expect(getFootballTimeoutsRemaining(live({ plays: [play] }), game)).toEqual({ home: 2, away: 3 });
  });

  it.each([
    ["null drives", { drives: null }],
    ["previous that is a string", { drives: { previous: "x" } }],
    ["previous that is an object", { drives: { previous: { a: 1 } } }],
    ["current that is a string", { drives: { current: "x" } }],
    ["current plays that are an object", { drives: { current: { plays: { a: 1 } } } }],
  ])("does not throw with %s", (_label, extra) => {
    expect(() => getFootballTimeoutsRemaining(live(extra), game)).not.toThrow();
    expect(getFootballTimeoutsRemaining(live(extra), game)).toEqual(FULL);
  });

  it("skips null drives and drives whose plays are not a list", () => {
    const summary = live({
      drives: {
        previous: [null, undefined, "x", { plays: null }, { plays: "x" }, { plays: [timeout(4, "home")] }],
        current: { plays: [timeout(4, "away")] }
      }
    });
    expect(getFootballTimeoutsRemaining(summary, game)).toEqual({ home: 2, away: 2 });
  });

  it.each([null, undefined, "x", 5, [], {}])("copes with the summary %j", (summary) => {
    expect(() => getFootballTimeoutsRemaining(summary, game)).not.toThrow();
  });

  it.each([null, undefined, "x", 5, {}])("copes with the game %j", (badGame) => {
    expect(() => getFootballTimeoutsRemaining(live({ plays: [timeout(4, "home")] }), badGame)).not.toThrow();
  });

  it("returns null when ESPN sends plays that are not a list", () => {
    expect(getFootballTimeoutsRemaining(live({ plays: "x" }), game)).toBeNull();
    expect(getFootballTimeoutsRemaining(live({ plays: { a: 1 } }), game)).toBeNull();
  });

  it.each(["x", {}, NaN, Infinity])("has no timeout count when the period is unreadable (%j)", (period) => {
    const summary = {
      header: { competitions: [{ status: { period, type: { state: "in" } } }] },
      plays: [timeout(4, "home")]
    };
    expect(getFootballTimeoutsRemaining(summary, { ...game, status: {} })).toBeNull();
  });

  it("never reports negative or more than the allowed timeouts", () => {
    const plays = Array.from({ length: 50 }, () => timeout(4, "home"));
    expect(getFootballTimeoutsRemaining(live({ plays }), game)).toEqual({ home: 0, away: 3 });
  });
});
