import { describe, expect, it } from 'vitest';
import { getBasketballTimeoutCounts } from '../basketballTimeouts';

const game = (league, period = 4) => ({
  league,
  status: { period },
  homeTeam: { id: 'home' },
  awayTeam: { id: 'away' },
});

const timeout = (period, teamId, type = 'Full Timeout') => ({
  period: { number: period },
  type: { text: type },
  team: { id: teamId },
  text: `${type} called by ${teamId}`,
});

describe('getBasketballTimeoutCounts', () => {
  it.each([
    ['nba', 7, 4],
    ['ncaam', 6, 2],
    ['ncaaw', 5, 2],
  ])('%s has %i regulation timeouts', (league, regulationTotal, regulationPeriods) => {
    const summary = {
      header: {
        competitions: [{
          status: { period: regulationPeriods, type: { state: 'in' } },
        }],
      },
      plays: [timeout(1, 'home'), timeout(regulationPeriods, 'away')],
    };

    expect(getBasketballTimeoutCounts(summary, game(league, regulationPeriods))).toEqual({
      home: { total: regulationTotal, remaining: regulationTotal - 1 },
      away: { total: regulationTotal, remaining: regulationTotal - 1 },
    });
  });

  it('adds two NBA timeouts for an overtime period', () => {
    const summary = {
      header: { competitions: [{ status: { period: 5, type: { state: 'in' } } }] },
      plays: [timeout(4, 'home'), timeout(5, 'home')],
    };

    expect(getBasketballTimeoutCounts(summary, game('nba', 5))).toEqual({
      home: { total: 9, remaining: 7 },
      away: { total: 9, remaining: 9 },
    });
  });

  it.each(['ncaam', 'ncaaw'])('adds one timeout per overtime for %s', league => {
    const summary = {
      header: { competitions: [{ status: { period: 4, type: { state: 'in' } } }] },
      plays: [timeout(3, 'away')],
    };

    const regulationTotal = league === 'ncaam' ? 6 : 5;
    expect(getBasketballTimeoutCounts(summary, game(league, 4))).toEqual({
      home: { total: regulationTotal + 2, remaining: regulationTotal + 2 },
      away: { total: regulationTotal + 2, remaining: regulationTotal + 1 },
    });
  });

  it('ignores official timeouts and counts charged coach challenges', () => {
    const summary = {
      header: { competitions: [{ status: { period: 4, type: { state: 'in' } } }] },
      plays: [
        timeout(1, 'home', 'OfficialTVTimeOut'),
        {
          period: { number: 4 },
          type: { text: "Coach's Challenge (Stands)" },
          text: '[Home] charged with a timeout',
          team: { id: 'home' },
        },
      ],
    };

    expect(getBasketballTimeoutCounts(summary, game('nba'))).toEqual({
      home: { total: 7, remaining: 6 },
      away: { total: 7, remaining: 7 },
    });
  });

  it('starts with the full regulation allotment before tipoff', () => {
    const summary = {
      header: { competitions: [{ status: { period: 0, type: { state: 'pre' } } }] },
    };

    expect(getBasketballTimeoutCounts(summary, game('ncaam', 0))).toEqual({
      home: { total: 6, remaining: 6 },
      away: { total: 6, remaining: 6 },
    });
  });

  it('returns null when the summary lacks play data or the league is unsupported', () => {
    expect(getBasketballTimeoutCounts({}, game('nba'))).toBeNull();
    expect(getBasketballTimeoutCounts({ plays: [] }, game('nhl'))).toBeNull();
  });
});
