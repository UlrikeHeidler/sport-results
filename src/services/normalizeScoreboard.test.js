import { describe, expect, it } from 'vitest';
import { normalizeScoreboard } from './normalizeScoreboard';

describe('normalizeScoreboard rankings', () => {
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
