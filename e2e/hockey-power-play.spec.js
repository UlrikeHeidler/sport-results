import { expect, test } from '@playwright/test';

/**
 * The power-play marker of a hockey tile must not move anything. jsdom has no layout, so this is
 * checked in a real browser: the marker is added to a tile the way BaseGameTile renders it (the logo
 * wrapped in .team-logo-pp-stack, followed by .power-play-marker) and the positions of the logo, the
 * game time and the tile height are compared before and after. Uses the NHL demo (dev server only).
 */

const measure = async (page, side) => page.evaluate((teamSide) => {
  const tile = document.querySelector('.game-tile');
  const teamInfo = tile.querySelectorAll('.team-info')[teamSide === 'away' ? 0 : 1];
  const y = el => el.getBoundingClientRect().top;
  const gameTime = tile.querySelector('.game-time');
  const before = { logo: y(teamInfo.querySelector('.team-logo')), gameTime: y(gameTime), tile: tile.getBoundingClientRect().height };

  const logo = teamInfo.querySelector('.team-logo');
  const stack = document.createElement('div');
  stack.className = 'team-logo-pp-stack';
  logo.replaceWith(stack);
  stack.append(logo);
  const marker = document.createElement('span');
  marker.className = 'power-play-marker';
  marker.textContent = 'PP';
  stack.append(marker);

  const after = { logo: y(logo), gameTime: y(gameTime), tile: tile.getBoundingClientRect().height };
  // Does the marker touch the (centred) game time text?
  const range = document.createRange();
  range.selectNodeContents(gameTime);
  const text = [...range.getClientRects()];
  const m = marker.getBoundingClientRect();
  const overlapsText = text.some(r => r.width > 0 && m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top);
  const tileBox = tile.getBoundingClientRect();
  // 1px of slack for rounding; the marker must not stick out of the tile (compact phone tiles have no room below).
  return { before, after, overlapsText, insideTile: m.left >= tileBox.left && m.right <= tileBox.right && m.bottom <= tileBox.bottom + 1 };
}, side);

for (const width of [1400, 380]) {
  for (const side of ['away', 'home']) {
    test(`a power play on the ${side} team moves nothing (viewport ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./?demo=true&games=nhl&speed=30');
      await page.getByTestId('demo-controls').waitFor();
      await expect(page.locator('.game-tile').first()).toBeVisible();
      await page.waitForTimeout(800);

      const { before, after, overlapsText, insideTile } = await measure(page, side);
      expect(after.logo).toBeCloseTo(before.logo, 1);
      expect(after.gameTime).toBeCloseTo(before.gameTime, 1);
      expect(after.tile).toBeCloseTo(before.tile, 1);
      expect(overlapsText).toBe(false);
      expect(insideTile).toBe(true);
    });
  }
}
