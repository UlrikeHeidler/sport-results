import { describe, expect, it } from 'vitest';
import { detectPossession } from '../detectPossession';

const home = { id: 'h1', abbreviation: 'HM', name: 'Home Team', displayName: 'Home Team FC' };
const away = { id: 'a1', abbreviation: 'AW', name: 'Away Team', displayName: 'Away Team FC' };

describe('detectPossession edge cases', () => {
  it('returns nothing without competition data', () => {
    expect(detectPossession(null, home, away)).toEqual({ which: null, label: null });
    expect(detectPossession(undefined, home, away)).toEqual({ which: null, label: null });
  });

  it('returns no possession for an empty situation', () => {
    expect(detectPossession({ situation: {} }, home, away)).toEqual({ which: null, label: null });
    expect(detectPossession({}, home, away)).toEqual({ which: null, label: null });
  });

  describe('possession given as an object', () => {
    it('uses its id', () => {
      const result = detectPossession({ situation: { possession: { id: 'H1' } } }, home, away);
      expect(result).toEqual({ which: 'home', label: 'H1' });
    });

    it('uses its abbreviation when there is no id', () => {
      const result = detectPossession({ situation: { possession: { abbreviation: 'AW' } } }, home, away);
      expect(result).toEqual({ which: 'away', label: 'AW' });
    });

    it('uses its display name when there is no id or abbreviation', () => {
      const result = detectPossession(
        { situation: { possession: { displayName: 'Away Team FC' } } },
        home,
        away,
      );
      expect(result).toEqual({ which: 'away', label: 'Away Team FC' });
    });
  });

  describe('current play on the drive', () => {
    it('uses the team abbreviation', () => {
      const competition = { drives: { currentPlay: { team: { abbreviation: 'HM' } } } };
      expect(detectPossession(competition, home, away)).toEqual({ which: 'home', label: 'HM' });
    });

    it('uses the team display name', () => {
      const competition = { drives: { currentPlay: { team: { displayName: 'Away Team FC' } } } };
      expect(detectPossession(competition, home, away)).toEqual({ which: 'away', label: 'Away Team FC' });
    });

    it('falls back to possessionTeamId when the team has no identifiers', () => {
      const competition = { drives: { currentPlay: { team: {}, possessionTeamId: 'a1' } } };
      expect(detectPossession(competition, home, away)).toEqual({ which: 'away', label: 'a1' });
    });

    it('uses possessionTeamId when there is no team on the play', () => {
      const competition = { drives: { currentPlay: { possessionTeamId: 'h1' } } };
      expect(detectPossession(competition, home, away)).toEqual({ which: 'home', label: 'h1' });
    });

    it('prefers the current play over the situation', () => {
      const competition = {
        situation: { possession: 'HM' },
        drives: { currentPlay: { team: { id: 'a1' } } },
      };
      expect(detectPossession(competition, home, away).which).toBe('away');
    });
  });

  describe('matching team fields', () => {
    it('matches case-insensitively', () => {
      expect(detectPossession({ situation: { possession: 'hm' } }, home, away).which).toBe('home');
      expect(detectPossession({ situation: { possession: 'aW' } }, home, away).which).toBe('away');
    });

    it('matches on competitorId, name and displayName', () => {
      const byCompetitor = detectPossession(
        { situation: { possession: 'c-9' } },
        { competitorId: 'c-9' },
        away,
      );
      const byName = detectPossession({ situation: { possession: 'Away Team' } }, home, away);
      const byDisplayName = detectPossession({ situation: { possession: 'Home Team FC' } }, home, away);

      expect(byCompetitor.which).toBe('home');
      expect(byName.which).toBe('away');
      expect(byDisplayName.which).toBe('home');
    });

    it('matches numeric ids', () => {
      const result = detectPossession(
        { situation: { possession: 22 } },
        { id: 11 },
        { id: 22 },
      );
      expect(result).toEqual({ which: 'away', label: 22 });
    });
  });

  describe('literal "home" and "away" values', () => {
    it.each([
      ['home', 'home'],
      ['Away', 'away'],
    ])('treats %s as the %s team', (raw, which) => {
      const result = detectPossession({ situation: { possession: raw } }, { id: 'x' }, { id: 'y' });
      expect(result).toEqual({ which, label: raw });
    });
  });

  describe('possession text', () => {
    it('uses the first word when it matches a team', () => {
      const result = detectPossession({ situation: { possessionText: 'HM ball on the 25' } }, home, away);
      expect(result).toEqual({ which: 'home', label: 'HM ball on the 25' });
    });

    it('matches the away team by first word', () => {
      const result = detectPossession({ situation: { possessionText: 'AW 40 yard line' } }, home, away);
      expect(result).toEqual({ which: 'away', label: 'AW 40 yard line' });
    });

    it('falls back to the words "home" and "away" in the text', () => {
      const homeResult = detectPossession({ situation: { possessionText: 'Home possession' } }, home, away);
      const awayResult = detectPossession({ situation: { possessionText: 'Away ball' } }, home, away);

      expect(homeResult).toEqual({ which: 'home', label: 'Home possession' });
      expect(awayResult).toEqual({ which: 'away', label: 'Away ball' });
    });
  });

  describe('possessionTeamId on the situation', () => {
    it('matches the home team', () => {
      const result = detectPossession({ situation: { possessionTeamId: 'H1' } }, home, away);
      expect(result).toEqual({ which: 'home', label: 'H1' });
    });

    it('matches the away team', () => {
      const result = detectPossession({ situation: { possessionTeamId: 'a1' } }, home, away);
      expect(result).toEqual({ which: 'away', label: 'a1' });
    });
  });

  describe('no match', () => {
    it('returns the raw value as the label when it matches nothing', () => {
      const result = detectPossession({ situation: { possession: 'XYZ' } }, home, away);
      expect(result).toEqual({ which: null, label: 'XYZ' });
    });

    it('ignores an unknown possessionTeamId', () => {
      const result = detectPossession({ situation: { possessionTeamId: 'zzz' } }, home, away);
      expect(result).toEqual({ which: null, label: null });
    });

    it('does not crash when team objects are missing', () => {
      expect(detectPossession({ situation: { possession: 'HM' } }, undefined, undefined))
        .toEqual({ which: null, label: 'HM' });
    });
  });
});
