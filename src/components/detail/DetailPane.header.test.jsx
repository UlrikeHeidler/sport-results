import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DetailPane from './DetailPane';
import { LEAGUE_COLORS } from '../../config/constants';
import { useGameDetail } from '../../hooks/useGameDetail';

vi.mock('../game-tiles/GameTileFactory', () => ({ default: () => null }));
vi.mock('./content/FootballDetailContent', () => ({ default: () => null }));
vi.mock('./content/BaseballDetailContent', () => ({ default: () => null }));
vi.mock('./content/HockeyDetailContent', () => ({ default: () => null }));
vi.mock('./content/BasketballDetailContent', () => ({ default: () => null }));
vi.mock('./content/SoccerDetailContent', () => ({ default: () => null }));

vi.mock('../../hooks/useGameDetail', () => ({
  useGameDetail: vi.fn((game) => ({ data: null, displayGame: game, loading: false, error: null })),
}));

const renderPane = (game, props = {}) => render(
  <DetailPane game={{ id: 'g1', status: { type: 'STATUS_SCHEDULED' }, ...game }} colorCoding onClose={() => {}} {...props} />
);

const hex = (color) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
};

afterEach(() => {
  vi.clearAllMocks();
  vi.mocked(useGameDetail).mockImplementation(game => ({
    data: null,
    displayGame: game,
    loading: false,
    error: null,
  }));
});

describe('detail pane header pills', () => {
  it.each(['nhl', 'nfl', 'ncaam', 'mls', 'bundesliga1'])('colours the %s pill with its league colour', (league) => {
    const { container } = renderPane({ league });
    const pill = container.querySelector('.detail-pane-league');
    expect(pill.style.backgroundColor).toBe(hex(LEAGUE_COLORS[league].primary));
    expect(pill.style.color).toBe('white');
  });

  it('keeps the default pill colour when colour coding is off', () => {
    const { container } = renderPane({ league: 'nhl' }, { colorCoding: false });
    expect(container.querySelector('.detail-pane-league').getAttribute('style')).toBeNull();
  });

  it('falls back to a safe colour for an unknown or hostile league key', () => {
    for (const league of ['__proto__', 'constructor', '<img src=x onerror=alert(1)>']) {
      const { container, unmount } = renderPane({ league });
      expect(container.querySelector('.detail-pane-league').style.backgroundColor).toBe(hex(LEAGUE_COLORS.nfl.primary));
      expect(container.querySelector('img[src="x"]')).toBeNull();
      unmount();
    }
  });

  it('shows playoffs, bowl and series pills in the league colour', () => {
    const playoff = renderPane({
      league: 'nhl',
      seasonType: { type: 3, slug: 'post-season' },
      series: { summary: 'BOS leads series 2-1' },
    });
    const pills = [...playoff.container.querySelectorAll('.season-phase-badge')];
    expect(pills.map(pill => pill.textContent)).toEqual(['PLAYOFFS', 'BOS leads series 2-1']);
    // The badges get the league colour as a CSS variable; index.css turns it into border, tint and text.
    for (const pill of pills) expect(pill.style.getPropertyValue('--badge-color')).toBe(LEAGUE_COLORS.nhl.primary);
    playoff.unmount();

    const bowl = renderPane({ league: 'fbs', seasonType: { type: 3, headline: 'Cure Bowl' } });
    expect([...bowl.container.querySelectorAll('.season-phase-badge')].map(pill => pill.textContent)).toEqual(['BOWL']);
  });

  it('shows no extra pills for a regular-season game', () => {
    const { container } = renderPane({ league: 'nhl', seasonType: { type: 2, slug: 'regular-season' } });
    expect(container.querySelectorAll('.season-phase-badge')).toHaveLength(0);
  });

  it('renders hostile series text as plain text and ignores a non-string summary', () => {
    const hostile = renderPane({ league: 'nhl', series: { summary: '<img src=x onerror=alert(1)>"><script>' } });
    expect(hostile.container.querySelector('.season-phase-badge').textContent).toBe('<img src=x onerror=alert(1)>"><script>');
    expect(hostile.container.querySelector('img[src="x"]')).toBeNull();
    expect(hostile.container.querySelector('script')).toBeNull();
    hostile.unmount();

    for (const summary of [{ text: 'x' }, ['x'], 42, '   ', null]) {
      const { container, unmount } = renderPane({ league: 'nhl', series: { summary } });
      expect(container.querySelectorAll('.season-phase-badge')).toHaveLength(0);
      unmount();
    }
  });

  it('shows broadcaster, location and an icon for outdoor weather', () => {
    vi.mocked(useGameDetail).mockReturnValue({
      data: {
        gameInfo: {
          venue: {
            fullName: 'Amon G. Carter Stadium',
            address: { city: 'Fort Worth', state: 'TX' },
          },
          weather: { temperature: 82, conditionId: 'Thunderstorms', gust: 18 },
        },
      },
      displayGame: { league: 'fbs', indoor: false, broadcast: 'ESPN+' },
      loading: false,
      error: null,
    });

    const { container } = renderPane({ league: 'fbs', indoor: false, broadcast: 'ESPN+' });

    expect(container.querySelector('.detail-pane-broadcast').textContent).toBe('ESPN+');
    expect(container.querySelector('.detail-pane-location').textContent).toBe('Fort Worth, TX');
    expect(container.querySelector('.detail-pane-weather-icon').textContent).toBe('⛈️');
    expect(container.querySelector('.detail-pane-weather-text').textContent).toBe('Thunderstorms, 82°F');
  });

  it('does not show weather icons or weather text for indoor games', () => {
    vi.mocked(useGameDetail).mockReturnValue({
      data: {
        gameInfo: {
          venue: { fullName: 'Caesars Superdome', address: { city: 'New Orleans', state: 'LA' } },
          weather: { temperature: 67, conditionId: 'Cloudy' },
        },
      },
      displayGame: { league: 'nfl', indoor: true },
      loading: false,
      error: null,
    });

    const { container } = renderPane({ league: 'nfl', indoor: true });

    expect(container.querySelector('.detail-pane-location').textContent)
      .toBe('Caesars Superdome, New Orleans, LA');
    expect(container.querySelector('.detail-pane-weather-icon')).toBeNull();
    expect(container.querySelector('.detail-pane-weather-text')).toBeNull();
    expect(container.querySelectorAll('.detail-pane-meta-separator')).toHaveLength(0);
  });

  it('only renders separators between available broadcaster, location, and weather entries', () => {
    vi.mocked(useGameDetail).mockReturnValue({
      data: {
        gameInfo: {
          venue: { address: { city: 'Seattle', state: 'WA' } },
          weather: { temperature: 45, conditionId: 'Rain' },
        },
      },
      displayGame: { league: 'mls', indoor: false, broadcast: 'ESPN+' },
      loading: false,
      error: null,
    });

    const allItems = renderPane({ league: 'mls', indoor: false, broadcast: 'ESPN+' });
    expect(allItems.container.querySelectorAll('.detail-pane-meta-separator')).toHaveLength(2);
    allItems.unmount();

    vi.mocked(useGameDetail).mockReturnValue({
      data: { gameInfo: { venue: { address: { city: 'Seattle', state: 'WA' } } } },
      displayGame: { league: 'mls' },
      loading: false,
      error: null,
    });
    const locationOnly = renderPane({ league: 'mls' });
    expect(locationOnly.container.querySelectorAll('.detail-pane-meta-separator')).toHaveLength(0);
    locationOnly.unmount();

    vi.mocked(useGameDetail).mockReturnValue({
      data: { gameInfo: { weather: { temperature: 45, conditionId: 'Rain' } } },
      displayGame: { league: 'mls', indoor: false },
      loading: false,
      error: null,
    });
    const weatherOnly = renderPane({ league: 'mls', indoor: false });
    expect(weatherOnly.container.querySelectorAll('.detail-pane-meta-separator')).toHaveLength(0);
  });

  it('does not infer outdoor weather when the venue type is unknown', () => {
    vi.mocked(useGameDetail).mockReturnValue({
      data: { gameInfo: { weather: { temperature: 40, conditionId: 'Clear' } } },
      displayGame: { league: 'mls' },
      loading: false,
      error: null,
    });

    const { container } = renderPane({ league: 'mls' });

    expect(container.querySelector('.detail-pane-weather-icon')).toBeNull();
    expect(container.querySelector('.detail-pane-weather-text')).toBeNull();
  });
});
