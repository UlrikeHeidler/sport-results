import { describe, expect, it } from 'vitest';
import { normalizeGameSummary } from '../normalizeGameSummary';

const NO_POWER_PLAY = { powerPlay: false, powerPlayTeamId: null, powerPlayTeam: null };

const homeRaw = { team: { id: '1', displayName: 'Home Team' } };
const awayRaw = { team: { id: '2', displayName: 'Away Team' } };

describe('normalizeGameSummary', () => {
  describe('locating the team data', () => {
    it('returns null without a summary', () => {
      expect(normalizeGameSummary(null)).toBeNull();
      expect(normalizeGameSummary(undefined)).toBeNull();
    });

    it('returns null when there are no teams to read', () => {
      expect(normalizeGameSummary({})).toBeNull();
      expect(normalizeGameSummary({ boxscore: { teams: [homeRaw] } })).toBeNull();
    });

    it('reads teams from boxscore.teams (first is home, second is away)', () => {
      const result = normalizeGameSummary({ boxscore: { teams: [homeRaw, awayRaw] } });

      expect(result.teams.home).toMatchObject({ id: '1', name: 'Home Team' });
      expect(result.teams.away).toMatchObject({ id: '2', name: 'Away Team' });
    });

    it('reads teams from gamepackageJSON.boxscore', () => {
      const result = normalizeGameSummary({
        gamepackageJSON: { boxscore: { teams: [homeRaw, awayRaw] } },
      });
      expect(result.teams.home.id).toBe('1');
    });

    it('reads teams from boxScore (capital S)', () => {
      const result = normalizeGameSummary({ boxScore: { teams: [homeRaw, awayRaw] } });
      expect(result.teams.away.id).toBe('2');
    });

    it('reads teams from the summary itself when there is no boxscore', () => {
      const result = normalizeGameSummary({ teams: [homeRaw, awayRaw] });
      expect(result.teams.home.id).toBe('1');
    });

    it('accepts a bare array of teams', () => {
      const result = normalizeGameSummary([homeRaw, awayRaw]);
      expect(result.teams.home.id).toBe('1');
      expect(result.teams.away.id).toBe('2');
    });

    it('accepts teams keyed as home and away', () => {
      const result = normalizeGameSummary({ boxscore: { teams: { home: homeRaw, away: awayRaw } } });

      expect(result.teams.home.id).toBe('1');
      expect(result.teams.away.id).toBe('2');
    });

    it('accepts a team object with only one side', () => {
      const result = normalizeGameSummary({ boxscore: { teams: { home: homeRaw } } });

      expect(result.teams.home.id).toBe('1');
      expect(result.teams.away).toBeNull();
    });

    it('accepts teams keyed by id, in key order', () => {
      const result = normalizeGameSummary({
        boxscore: { teamsById: { 77: homeRaw, 88: awayRaw } },
      });

      expect(result.teams.home.id).toBe('1');
      expect(result.teams.away.id).toBe('2');
    });

    it('leaves a missing side null when teamsById has a single team', () => {
      const result = normalizeGameSummary({ boxscore: { teamsById: { 77: homeRaw } } });

      expect(result.teams.home.id).toBe('1');
      expect(result.teams.away).toBeNull();
    });
  });

  describe('team fields', () => {
    const summaryFor = team => normalizeGameSummary({ boxscore: { teams: [team, awayRaw] } });

    it.each([
      ['team.id', { team: { id: 'a' }, teamId: 'b', id: 'c' }, 'a'],
      ['teamId', { team: {}, teamId: 'b', id: 'c' }, 'b'],
      ['id', { team: {}, id: 'c' }, 'c'],
    ])('takes the id from %s first', (_label, team, expected) => {
      expect(summaryFor(team).teams.home.id).toBe(expected);
    });

    it('falls back to null when there is no id or name', () => {
      expect(summaryFor({}).teams.home).toMatchObject({ id: null, name: null });
    });

    it.each([
      [{ displayName: 'Display', name: 'Name', shortName: 'Short' }, 'Display'],
      [{ name: 'Name', shortName: 'Short' }, 'Name'],
      [{ shortName: 'Short' }, 'Short'],
    ])('picks the best available name from %o', (team, expected) => {
      expect(summaryFor({ team }).teams.home.name).toBe(expected);
    });

    it('has no goalie when none is listed', () => {
      expect(summaryFor(homeRaw).teams.home.goalie).toBeNull();
    });

    it('reads the goalie from a goalies list with nested stats', () => {
      const team = {
        ...homeRaw,
        goalies: [{ person: { fullName: 'Jane Keeper' }, stats: { saves: 22, shotsAgainst: 24 } }],
      };
      expect(summaryFor(team).teams.home.goalie).toEqual({ name: 'Jane Keeper', saves: 22, shots: 24 });
    });

    it('finds the goalie among players by position', () => {
      const team = {
        ...homeRaw,
        players: [
          { name: 'Skater', position: { abbreviation: 'C' } },
          { name: 'Goalie Guy', position: { abbreviation: 'G' }, saves: 10, shotsAgainst: 11 },
        ],
      };
      expect(summaryFor(team).teams.home.goalie).toEqual({ name: 'Goalie Guy', saves: 10, shots: 11 });
    });

    it('falls back to a single goalie property', () => {
      const team = { ...homeRaw, goalie: { playerName: 'Solo', statistics: { saves: 5, shots: 6 } } };
      expect(summaryFor(team).teams.home.goalie).toEqual({ name: 'Solo', saves: 5, shots: 6 });
    });

    it.each([
      [{ person: { fullName: 'Full' }, name: 'Short', playerName: 'P' }, 'Full'],
      [{ name: 'Short', playerName: 'P' }, 'Short'],
      [{ playerName: 'P', person: { displayName: 'D' } }, 'P'],
      [{ person: { displayName: 'D' } }, 'D'],
    ])('picks the goalie name from %o', (goalie, expected) => {
      expect(summaryFor({ ...homeRaw, goalies: [goalie] }).teams.home.goalie.name).toBe(expected);
    });

    it('treats a goalie without a name as no goalie', () => {
      expect(summaryFor({ ...homeRaw, goalies: [{ stats: { saves: 3 } }] }).teams.home.goalie).toBeNull();
    });

    it('keeps zero saves and shots instead of treating them as missing', () => {
      const team = { ...homeRaw, goalies: [{ name: 'Fresh', stats: { saves: 0, shotsAgainst: 0 } }] };
      expect(summaryFor(team).teams.home.goalie).toEqual({ name: 'Fresh', saves: 0, shots: 0 });
    });

    it('reports null saves and shots when stats are missing', () => {
      const team = { ...homeRaw, goalies: [{ name: 'Mystery' }] };
      expect(summaryFor(team).teams.home.goalie).toEqual({ name: 'Mystery', saves: null, shots: null });
    });

    it.each(['emptyNet', 'isEmptyNet', 'goaliePulled'])('flags an empty net via %s', flag => {
      expect(summaryFor({ ...homeRaw, [flag]: true }).teams.home.emptyNet).toBe(true);
    });

    it('does not flag an empty net by default', () => {
      expect(summaryFor(homeRaw).teams.home.emptyNet).toBe(false);
    });
  });

  describe('power play detection', () => {
    const competitors = [
      { id: '1', team: { displayName: 'Home Team' } },
      { id: '2', team: { name: 'Away Team' } },
    ];
    const build = plays => ({
      boxscore: { teams: [homeRaw, awayRaw] },
      header: { competitions: [{ competitors }] },
      plays,
    });
    const powerPlay = teamId => ({ team: { id: teamId }, strength: { id: '702' } });

    it('reports no power play without plays', () => {
      expect(normalizeGameSummary({ boxscore: { teams: [homeRaw, awayRaw] } }).situation).toEqual(NO_POWER_PLAY);
      expect(normalizeGameSummary(build([])).situation).toEqual(NO_POWER_PLAY);
    });

    it('reports no power play when plays is not a list', () => {
      expect(normalizeGameSummary(build('nope')).situation).toEqual(NO_POWER_PLAY);
    });

    it('only looks at the latest play', () => {
      const result = normalizeGameSummary(build([powerPlay('1'), { team: { id: '1' }, strength: { id: '701' } }]));
      expect(result.situation).toEqual(NO_POWER_PLAY);
    });

    it('detects a power play by strength id', () => {
      expect(normalizeGameSummary(build([powerPlay('1')])).situation).toEqual({
        powerPlay: true,
        powerPlayTeamId: '1',
        powerPlayTeam: 'Home Team',
      });
    });

    it.each([
      [{ abbreviation: 'Power Play' }],
      [{ text: 'power_play' }],
    ])('detects a power play from the strength label %o', strength => {
      const result = normalizeGameSummary(build([{ team: { id: '2' }, strength }]));
      expect(result.situation).toMatchObject({ powerPlay: true, powerPlayTeamId: '2', powerPlayTeam: 'Away Team' });
    });

    it('credits the opponent when the play is short-handed', () => {
      const result = normalizeGameSummary(build([{ team: { id: '1' }, strength: { id: '703' } }]));
      expect(result.situation).toEqual({ powerPlay: true, powerPlayTeamId: '2', powerPlayTeam: 'Away Team' });
    });

    it('detects short-handed from the label', () => {
      const result = normalizeGameSummary(build([{ team: { id: '2' }, strength: { text: 'Short Handed' } }]));
      expect(result.situation).toMatchObject({ powerPlay: true, powerPlayTeamId: '1' });
    });

    it('reports no power play for even strength', () => {
      const result = normalizeGameSummary(build([{ team: { id: '1' }, strength: { id: '701' } }]));
      expect(result.situation).toEqual(NO_POWER_PLAY);
    });

    it('reports no power play when the play has no team', () => {
      expect(normalizeGameSummary(build([{ strength: { id: '702' } }])).situation).toEqual(NO_POWER_PLAY);
    });

    it('reports no power play when no competitor matches', () => {
      expect(normalizeGameSummary(build([powerPlay('999')])).situation).toEqual(NO_POWER_PLAY);
    });

    it('reports no power play when the header has no competitors', () => {
      const result = normalizeGameSummary({ boxscore: { teams: [homeRaw, awayRaw] }, plays: [powerPlay('1')] });
      expect(result.situation).toEqual(NO_POWER_PLAY);
    });

    it('matches competitors by team.id when they have no top-level id', () => {
      const result = normalizeGameSummary({
        boxscore: { teams: [homeRaw, awayRaw] },
        header: { competitions: [{ competitors: [{ team: { id: '1', displayName: 'Nested Home' } }] }] },
        plays: [powerPlay('1')],
      });
      expect(result.situation).toMatchObject({ powerPlay: true, powerPlayTeam: 'Nested Home' });
    });

    it('attaches the situation for every team layout', () => {
      const plays = [powerPlay('1')];
      const header = { competitions: [{ competitors }] };
      const layouts = [
        { boxscore: { teams: { home: homeRaw, away: awayRaw } } },
        { boxscore: { teamsById: { a: homeRaw, b: awayRaw } } },
      ];

      for (const layout of layouts) {
        expect(normalizeGameSummary({ ...layout, header, plays }).situation.powerPlay).toBe(true);
      }
    });
  });
});
