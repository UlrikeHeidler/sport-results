import { expect, test } from '@playwright/test';
import {
  daysAgo,
  espnEvent,
  openLigaMatch,
  seedApp,
  stubEspn,
  stubOpenLigaDb,
} from './fixtures';

const BULLS = { id: 7, name: 'Chicago Bulls', abbreviation: 'CHI' };
const CELTICS = { id: 8, name: 'Boston Celtics', abbreviation: 'BOS' };
const HEAT = { id: 9, name: 'Miami Heat', abbreviation: 'MIA' };
const KNICKS = { id: 10, name: 'New York Knicks', abbreviation: 'NYK' };

const NBA_GAMES = [
  espnEvent({ id: 1, status: 'live', home: BULLS, away: CELTICS, score: [50, 55] }),
  espnEvent({ id: 2, status: 'final', home: HEAT, away: KNICKS, score: [90, 95] }),
];
const NHL_GAMES = [
  espnEvent({
    id: 3,
    home: { id: 21, name: 'Detroit Red Wings', abbreviation: 'DET' },
    away: { id: 22, name: 'Boston Bruins', abbreviation: 'BOS' },
  }),
];

const tiles = page => page.locator('.game-tile');
const errorBanner = page => page.getByText('The API request failed.');

test.describe('smoke', () => {
  test('loads games from several leagues without an error', async ({ page, context }) => {
    await seedApp(context, { leagues: ['nba', 'nhl'] });
    await stubEspn(page, { scoreboards: { nba: NBA_GAMES, nhl: NHL_GAMES } });

    await page.goto('./');

    await expect(tiles(page)).toHaveCount(3);
    await expect(tiles(page).filter({ hasText: 'Chicago Bulls' })).toHaveCount(1);
    await expect(errorBanner(page)).toHaveCount(0);
  });

  test('shows the MLS playoff series standing and dims a game that is not needed', async ({ page, context }) => {
    const playoffs = { seasonSlug: 'western-conference-playoffs---round-one', seasonType: 13835 };
    await seedApp(context, { leagues: ['mls'] });
    await stubEspn(page, {
      scoreboards: {
        mls: [
          espnEvent({
            id: 10, status: 'scheduled', ...playoffs,
            series: { totalCompetitions: 3, completed: true },
            note: 'DAL win series 2-0',
          }),
          espnEvent({
            id: 11, status: 'final', score: [2, 1], ...playoffs,
            home: { id: 31, name: 'Houston Dynamo', abbreviation: 'HOU' },
            away: { id: 32, name: 'San Jose Earthquakes', abbreviation: 'SJ' },
            series: { totalCompetitions: 3, completed: false },
            note: 'Series tied 1-1',
          }),
        ],
      },
    });

    await page.goto('./');

    const decided = tiles(page).filter({ hasText: 'NOT NEEDED' });
    await expect(decided).toHaveCount(1);
    await expect(decided).toHaveClass(/series-not-needed/);
    await expect(decided).toContainText('DAL win series 2-0');

    const played = tiles(page).filter({ hasText: 'Series tied 1-1' });
    await expect(played).toContainText('PLAYOFFS');
    await expect(played).not.toHaveClass(/series-not-needed/);

    // The not-needed game sorts below the game that was played.
    await expect(tiles(page).last()).toContainText('NOT NEEDED');
  });

  test('marks only the games of favorite teams with a star', async ({ page, context }) => {
    await seedApp(context, { leagues: ['nba'], favoriteTeams: ['nba7'] }); // Chicago Bulls
    await stubEspn(page, { scoreboards: { nba: NBA_GAMES } });

    await page.goto('./');

    await expect(tiles(page)).toHaveCount(2);
    const starred = tiles(page).filter({ has: page.locator('.favorite-star--desktop') });
    await expect(starred).toHaveCount(1);
    await expect(starred).toContainText('Chicago Bulls');
  });

  test('a favorite can be picked in Settings', async ({ page, context }) => {
    await seedApp(context, { leagues: ['nba'] });
    await stubEspn(page, { scoreboards: { nba: NBA_GAMES } });

    await page.goto('./');
    await expect(tiles(page)).toHaveCount(2);
    await expect(page.locator('.favorite-star--desktop')).toHaveCount(0);

    // The header starts collapsed; the trophy opens it, and Settings lives inside.
    await page.locator('.header-menu-icon').click();
    await page.getByTitle('Settings').click();
    const favorites = page.locator('.setting-group', { has: page.getByRole('heading', { name: /Favorite Teams/ }) });
    await favorites.getByLabel('Miami Heat (NBA)').check();
    await page.getByRole('button', { name: 'Save Settings' }).click();

    const starred = tiles(page).filter({ has: page.locator('.favorite-star--desktop') });
    await expect(starred).toHaveCount(1);
    await expect(starred).toContainText('Miami Heat');
  });

  test('one failing league does not blank the page and is named in a toast', async ({ page, context }) => {
    const failuresSeen = [];
    await seedApp(context, { leagues: ['nba', 'nhl'] });
    await stubEspn(page, { scoreboards: { nba: NBA_GAMES }, failing: ['nhl'], failuresSeen });

    await page.goto('./');

    await expect(tiles(page)).toHaveCount(2);
    await expect(page.getByText('Could not load NHL')).toBeVisible();
    await expect(errorBanner(page)).toHaveCount(0);
    // The scoreboard request is retried once before giving up.
    expect(failuresSeen.length).toBeGreaterThanOrEqual(2);
  });

  test('when every league fails, the error names the leagues', async ({ page, context }) => {
    await seedApp(context, { leagues: ['nhl'] });
    await stubEspn(page, { failing: ['nhl'] });

    await page.goto('./');

    await expect(page.getByText(/Could not load NHL/)).toBeVisible();
    await expect(tiles(page)).toHaveCount(0);
  });

  test('switching to yesterday loads OpenLigaDB games', async ({ page, context }) => {
    const yesterdayNoon = daysAgo(1);
    yesterdayNoon.setUTCHours(12, 0, 0, 0);
    await seedApp(context, { leagues: ['bl3'], openLigaDb: true });
    await stubEspn(page);
    await stubOpenLigaDb(page, [openLigaMatch(501, yesterdayNoon)]);

    await page.goto('./');
    await page.getByRole('button', { name: 'Previous day' }).click();

    await expect(tiles(page)).toHaveCount(1);
    // Tiles show the league badge and the score (away @ home).
    await expect(tiles(page).first()).toContainText('BL3');
    await expect(tiles(page).first()).toContainText('1@2');
    await expect(errorBanner(page)).toHaveCount(0);
  });
});
