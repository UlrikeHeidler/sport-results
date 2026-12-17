import { expect, test } from '@playwright/test';

/**
 * Layout of the scorer list on a finished soccer tile, checked in a real browser (jsdom has no
 * layout). It uses demo mode, which replays a recorded MLS match, so it is deterministic and never
 * touches the real APIs. Demo mode only exists on the dev server, which is what these tests run on.
 */

const openFinishedMatch = async (page, width) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./?demo=true&games=mls&speed=30');
  await page.getByTestId('demo-controls').waitFor();
  await page.getByTitle('Play / pause').click();
  await page.getByTitle('Demo settings').click();
  await page.getByLabel('Phase').selectOption({ label: 'Full time' });
  await page.keyboard.press('Escape');
  await expect(page.locator('.scorer-entry').first()).toBeVisible();
};

const measure = page => page.evaluate(() => {
  const list = document.querySelector('.soccer-scorers');
  const rect = element => element.getBoundingClientRect();
  const away = [...list.querySelectorAll('.scorer-col--away .scorer-entry')];
  const home = [...list.querySelectorAll('.scorer-col--home .scorer-entry')];
  const fontSize = parseFloat(getComputedStyle(list).fontSize);
  return {
    listWidth: rect(list).width,
    gap: Math.min(...home.map(entry => rect(entry).left)) - Math.max(...away.map(entry => rect(entry).right)),
    widestEntryEm: Math.max(...[...away, ...home].map(entry => rect(entry).width)) / fontSize,
    listOverflows: list.scrollWidth > list.clientWidth + 1,
    pageOverflows: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});

test.describe('soccer scorer list layout', () => {
  for (const width of [520, 900, 1400, 1900]) {
    test(`leaves only a small gap between the columns at ${width}px`, async ({ page }) => {
      await openFinishedMatch(page, width);
      const layout = await measure(page);
      // The recorded descriptions are long, so the columns fill the row and only the column gap is left.
      expect(layout.gap).toBeGreaterThanOrEqual(8);
      expect(layout.gap).toBeLessThanOrEqual(24);
      // Never narrower than the old fixed cap of 20ch (about 11em), whatever the tile width.
      expect(layout.widestEntryEm).toBeGreaterThan(10);
      expect(layout.listOverflows).toBe(false);
      expect(layout.pageOverflows).toBe(false);
    });
  }

  test('gives entries more text as the list gets wider, and keeps the gap small', async ({ page }) => {
    await openFinishedMatch(page, 1400);
    const widest = [];
    for (const width of [260, 420, 640, 900]) {
      await page.evaluate(listWidth => {
        document.querySelector('.soccer-scorers').style.width = `${listWidth}px`;
      }, width);
      const layout = await measure(page);
      expect(layout.gap).toBeGreaterThanOrEqual(8);
      expect(layout.gap).toBeLessThanOrEqual(24);
      expect(layout.listOverflows).toBe(false);
      widest.push(layout.widestEntryEm);
    }
    // Every step shows more of each entry, and the widest list goes well past the old 20ch cap.
    for (let i = 1; i < widest.length; i += 1) expect(widest[i]).toBeGreaterThan(widest[i - 1]);
    expect(widest.at(-1)).toBeGreaterThan(22);
  });

  test('a hostile, enormous entry cannot widen the tile or squeeze the other side out', async ({ page }) => {
    await openFinishedMatch(page, 700);
    await page.evaluate(() => {
      const [first] = document.querySelectorAll('.scorer-col--away .scorer-entry-text');
      first.textContent = `<img src=x onerror=alert(1)> ${'x'.repeat(5000)}`;
    });
    const layout = await measure(page);
    expect(layout.listOverflows).toBe(false);
    expect(layout.pageOverflows).toBe(false);
    // The home side still shows its entries at a readable width.
    const homeWidths = await page.locator('.scorer-col--home .scorer-entry').evaluateAll(
      entries => entries.map(entry => entry.getBoundingClientRect().width),
    );
    expect(Math.min(...homeWidths)).toBeGreaterThan(40);
  });

  test('keeps the click-for-details popup readable and on screen', async ({ page }) => {
    await openFinishedMatch(page, 520);
    for (const side of ['away', 'home']) {
      await page.locator(`.scorer-col--${side} .scorer-entry`).first().click();
      const popup = await page.locator('.scorer-popup').boundingBox();
      expect(popup.width).toBeGreaterThan(150);
      expect(popup.x).toBeGreaterThanOrEqual(0);
      expect(popup.x + popup.width).toBeLessThanOrEqual(520);
    }
  });
});
