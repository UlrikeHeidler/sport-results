import { describe, expect, it } from 'vitest';
import { getGameHeaderConditions } from './gameConditions';

describe('getGameHeaderConditions', () => {
  it.each([
    ['Sunny', 75, 2, '☀️'],
    ['Cloudy', 65, 5, '☁️'],
    ['Rain', 60, 12, '🌧️'],
    ['Snow', 28, 8, '🌨️'],
    ['Clear', 35, 3, '🥶'],
    ['Clear', 72, 27, '💨'],
    ['Thunderstorms', 75, 10, '⛈️'],
  ])('chooses %s weather icon based on condition and measurements', (conditionId, temperature, gust, icon) => {
    const conditions = getGameHeaderConditions(
      { indoor: false },
      { weather: { conditionId, temperature, gust } },
    );
    expect(conditions.icon).toBe(icon);
  });

  it('maps ESPN numeric condition IDs to descriptions instead of exposing the code', () => {
    const conditions = getGameHeaderConditions(
      { indoor: false },
      { weather: { conditionId: '1', temperature: 58 } },
    );

    expect(conditions).toMatchObject({
      icon: '☀️',
      weatherText: 'Sunny, 58°F',
    });
    expect(conditions.weatherText).not.toContain('1');
  });

  it('omits unknown numeric condition IDs from the display text', () => {
    const conditions = getGameHeaderConditions(
      { indoor: false },
      { weather: { conditionId: '999', temperature: 58 } },
    );

    expect(conditions.weatherText).toBe('58°F');
    expect(conditions.weatherText).not.toContain('999');
  });

  it('uses the short city and region and falls back to venue name', () => {
    expect(getGameHeaderConditions({}, {
      venue: { fullName: 'Outdoor Arena', address: { city: 'Somewhere', state: 'CA' } },
    })).toMatchObject({ location: 'Somewhere, CA', venueName: 'Outdoor Arena' });
    expect(getGameHeaderConditions({}, { venue: { fullName: 'Outdoor Arena' } }).location)
      .toBe('Outdoor Arena');
  });

  it('shows the full venue name and city for indoor games', () => {
    expect(getGameHeaderConditions({ indoor: true }, {
      venue: { fullName: 'Caesars Superdome', address: { city: 'New Orleans', state: 'LA' } },
      weather: { conditionId: 'Cloudy', temperature: 67 },
    })).toMatchObject({
      location: 'Caesars Superdome, New Orleans, LA',
      icon: null,
      weatherText: '',
    });
  });

  it('suppresses weather unless ESPN explicitly identifies an outdoor venue', () => {
    const gameInfo = { weather: { conditionId: 'Rain', temperature: 50 } };
    expect(getGameHeaderConditions({ indoor: true }, gameInfo)).toBeNull();
    expect(getGameHeaderConditions({}, gameInfo)).toBeNull();
  });

  it('does not render malformed or hostile API text as markup', () => {
    const conditions = getGameHeaderConditions(
      { indoor: false, venue: '<img src=x onerror=alert(1)>' },
      {
        venue: { address: { city: '<script>alert(1)</script>' } },
        weather: { conditionId: 42, temperature: Infinity, gust: 'strong' },
      },
    );
    expect(conditions.location).toBe('<script>alert(1)</script>');
    expect(conditions.weatherText).toBe('');
    expect(conditions.icon).toBeNull();
  });
});
