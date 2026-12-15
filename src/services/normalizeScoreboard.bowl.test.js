import { describe, expect, it } from 'vitest';
import { normalizeScoreboard } from './normalizeScoreboard';

const event = (notes) => ({
  id: '1',
  date: '2026-01-01T20:00Z',
  season: { year: 2025, type: 3, slug: 'post-season' },
  competitions: [{
    notes,
    status: { type: { name: 'STATUS_SCHEDULED', completed: false } },
    competitors: [
      { id: 'home', homeAway: 'home', team: { id: 'home', name: 'A', abbreviation: 'A' } },
      { id: 'away', homeAway: 'away', team: { id: 'away', name: 'B', abbreviation: 'B' } },
    ],
  }],
});

describe('normalizeScoreboard season headline', () => {
  it('captures the event note headline', () => {
    const [g] = normalizeScoreboard({ events: [event([{ type: 'event', headline: 'Pop-Tarts Bowl' }])] }, 'fbs');
    expect(g.seasonType.headline).toBe('Pop-Tarts Bowl');
  });

  it.each([[undefined], [null], [[]], [[{ type: 'event', headline: 42 }]], ['junk']])(
    'tolerates malformed notes %j', (notes) => {
      const [g] = normalizeScoreboard({ events: [event(notes)] }, 'fbs');
      expect(g.seasonType.headline).toBeNull();
    });

  it('truncates oversized headlines', () => {
    const [g] = normalizeScoreboard({ events: [event([{ type: 'event', headline: 'x'.repeat(10000) }])] }, 'fbs');
    expect(g.seasonType.headline.length).toBeLessThanOrEqual(200);
  });
});
