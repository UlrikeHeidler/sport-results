import { describe, expect, it } from 'vitest';
import { normalizeScoreboard } from './normalizeScoreboard';

describe('normalizeScoreboard rankings', () => {
  it('preserves the venue indoor flag when ESPN provides it', () => {
    const data = {
      events: [{
        id: 'indoor-game',
        date: '2026-11-29T18:00:00Z',
        competitions: [{
          status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
          venue: { fullName: 'Caesars Superdome', indoor: true },
          competitors: [
            { id: 'away', homeAway: 'away', team: { id: 'away', name: 'Away' } },
            { id: 'home', homeAway: 'home', team: { id: 'home', name: 'Home' } },
          ],
        }],
      }],
    };

    expect(normalizeScoreboard(data, 'fbs')[0]).toMatchObject({
      venue: 'Caesars Superdome',
      indoor: true,
    });
  });

  it('leaves the venue indoor flag unset if ESPN does not provide a boolean', () => {
    const data = {
      events: [{
        id: 'unknown-venue-game',
        date: '2026-11-29T18:00:00Z',
        competitions: [{
          status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
          venue: { fullName: 'Unknown Venue', indoor: 'false' },
          competitors: [
            { id: 'away', homeAway: 'away', team: { id: 'away', name: 'Away' } },
            { id: 'home', homeAway: 'home', team: { id: 'home', name: 'Home' } },
          ],
        }],
      }],
    };

    expect(normalizeScoreboard(data, 'nfl')[0]).not.toHaveProperty('indoor');
  });

  it('keeps each ranking attached to its home or away team regardless of competitor order', () => {
    const data = {
      events: [{
        id: 'ranked-game',
        date: '2026-11-29T18:00:00Z',
        competitions: [{
          status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
          competitors: [
            {
              id: 'away',
              homeAway: 'away',
              curatedRank: { current: 4 },
              team: { id: 'away', name: 'Away', abbreviation: 'AWY' }
            },
            {
              id: 'home',
              homeAway: 'home',
              curatedRank: { current: 12 },
              team: { id: 'home', name: 'Home', abbreviation: 'HME' }
            }
          ]
        }]
      }]
    };

    const [game] = normalizeScoreboard(data, 'fbs');

    expect(game.homeTeam.ranking).toBe(12);
    expect(game.awayTeam.ranking).toBe(4);
  });

  it('preserves the ESPN league season year for standings requests', () => {
    const data = {
      leagues: [{ season: { year: 2027 } }],
      events: [{
        id: 'seasoned-game',
        date: '2026-11-29T18:00:00Z',
        competitions: [{
          status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
          competitors: [
            { id: 'away', homeAway: 'away', team: { id: 'away', name: 'Away' } },
            { id: 'home', homeAway: 'home', team: { id: 'home', name: 'Home' } },
          ],
        }],
      }],
    };

    expect(normalizeScoreboard(data, 'nba')[0].seasonYear).toBe(2027);
  });
});

describe('normalizeScoreboard broadcaster', () => {
  const broadcastOf = competitionFields => {
    const data = {
      events: [{
        id: 'tv-game',
        date: '2026-12-19T18:00:00Z',
        competitions: [{
          status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
          competitors: [
            { id: 'away', homeAway: 'away', team: { id: 'away', name: 'Away' } },
            { id: 'home', homeAway: 'home', team: { id: 'home', name: 'Home' } },
          ],
          ...competitionFields,
        }],
      }],
    };
    return normalizeScoreboard(data, 'bundesliga1')[0].broadcast;
  };

  it('uses the broadcast string when ESPN sends one', () => {
    expect(broadcastOf({ broadcast: 'ESPN+/NHL Net', broadcasts: [{ market: 'national', names: ['Other'] }] }))
      .toBe('ESPN+/NHL Net');
  });

  it('falls back to the national broadcasters when the string is empty (Bundesliga on Fandango)', () => {
    expect(broadcastOf({ broadcast: '', broadcasts: [{ market: 'national', names: ['Fandango'] }] })).toBe('Fandango');
    expect(broadcastOf({ broadcast: '', broadcasts: [{ market: 'national', names: ['USA Net'] }] })).toBe('USA Net');
  });

  it('joins several national broadcasters like the broadcast string does, without repeats', () => {
    expect(broadcastOf({
      broadcasts: [
        { market: 'national', names: ['ESPN+', 'NHL Net'] },
        { market: 'national', names: ['NHL Net'] },
      ],
    })).toBe('ESPN+/NHL Net');
  });

  it('does not show local broadcasters', () => {
    expect(broadcastOf({
      broadcast: '',
      broadcasts: [{ market: 'home', names: ['MavsTV'] }, { market: 'away', names: ['Spectrum Sports Net'] }],
    })).toBeNull();
  });

  it('has no broadcaster when ESPN lists none', () => {
    expect(broadcastOf({})).toBeNull();
    expect(broadcastOf({ broadcast: '', broadcasts: [] })).toBeNull();
  });

  it.each([
    ['null', null],
    ['a string', 'Fandango'],
    ['an object', { market: 'national', names: ['Fandango'] }],
    ['entries that are not objects', [null, 3, 'x', ['national']]],
    ['names that are not a list', [{ market: 'national', names: 'Fandango' }]],
    ['names that are not text', [{ market: 'national', names: [1, null, {}, ['x'], '', '   '] }]],
  ])('ignores malformed broadcasts: %s', (_label, broadcasts) => {
    expect(broadcastOf({ broadcast: '', broadcasts })).toBeNull();
  });

  it('ignores a broadcast that is not text', () => {
    expect(broadcastOf({ broadcast: { name: 'ESPN' } })).toBeNull();
    expect(broadcastOf({ broadcast: ['ESPN'] })).toBeNull();
    expect(broadcastOf({ broadcast: 42 })).toBeNull();
  });

  it('keeps hostile names as bounded plain text', () => {
    const hostile = `<img src=x onerror=alert(1)>${'x'.repeat(10_000)}`;
    const fromList = broadcastOf({ broadcasts: [{ market: 'national', names: [hostile] }] });
    const fromString = broadcastOf({ broadcast: hostile });
    for (const result of [fromList, fromString]) {
      expect(result.startsWith('<img src=x')).toBe(true);
      expect(result.length).toBeLessThanOrEqual(100);
    }
  });
});

describe('normalizeScoreboard playoff series', () => {
  const build = (competitionExtras = {}) => ({
    events: [{
      id: 'mls-playoff',
      date: '2026-11-28T19:30Z',
      season: { year: 2026, type: 13835, slug: 'western-conference-playoffs---round-one' },
      competitions: [{
        status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
        competitors: [
          { id: 'away', homeAway: 'away', team: { id: 'away', name: 'Away' } },
          { id: 'home', homeAway: 'home', team: { id: 'home', name: 'Home' } },
        ],
        ...competitionExtras,
      }],
    }],
  });

  it('falls back to the event note for the series summary (MLS)', () => {
    const [game] = normalizeScoreboard(build({
      series: { totalCompetitions: 3, completed: false, competitors: [{ id: 'home' }, { id: 'away' }] },
      notes: [{ type: 'event', text: 'Series tied 1-1' }],
    }), 'mls');
    expect(game.series).toMatchObject({ summary: 'Series tied 1-1', totalCompetitions: 3 });
  });

  it('prefers series.summary when ESPN provides it (MLB)', () => {
    const [game] = normalizeScoreboard(build({
      series: { summary: 'NYY leads 2-1', totalCompetitions: 7 },
      notes: [{ type: 'event', text: 'ignored' }],
    }), 'mlb');
    expect(game.series.summary).toBe('NYY leads 2-1');
  });

  it('has no series for regular-season games', () => {
    const [game] = normalizeScoreboard(build({ notes: [{ type: 'event', text: 'something' }] }), 'mls');
    expect(game.series).toBeNull();
  });

  it('keeps whether the series is already decided', () => {
    const decided = normalizeScoreboard(build({
      series: { totalCompetitions: 3, completed: true },
      notes: [{ type: 'event', text: 'DAL win series 2-0' }],
    }), 'mls')[0];
    const open = normalizeScoreboard(build({
      series: { totalCompetitions: 3, completed: false },
      notes: [{ type: 'event', text: 'Series tied 1-1' }],
    }), 'mls')[0];

    expect(decided.series.completed).toBe(true);
    expect(open.series.completed).toBe(false);
  });
});
