import { expect, test } from '@playwright/test';

/**
 * The match timeline of a live soccer game, checked in a real browser (jsdom has no layout): the
 * second-yellow card is drawn as a split square, and it sits on the same line, at the same size, as
 * the emoji markers around it. It uses demo mode, which replays a recorded MLS match, so it is
 * deterministic. Demo mode only exists on the dev server, which is what these tests run on.
 */

// Just after the sending-off at 72', with yellow cards and substitutions on the same side of the timeline.
const openTimelineAfterSendingOff = async page => {
  await page.setViewportSize({ width: 1300, height: 900 });
  await page.goto('./?demo=true&games=mls&speed=30');
  await page.getByTestId('demo-controls').waitFor();
  await page.getByTitle('Play / pause').click();
  for (let card = 0; card < 4; card += 1) await page.getByTitle('Next card').click();
  await page.locator('button:has-text("🔎")').first().click();
  await expect(page.locator('.timeline-event').first()).toBeVisible();
  await page.waitForTimeout(600);
};

const awayMarkers = page => page.locator('.soccer-timeline-away .timeline-event').evaluateAll(markers => markers.map(marker => {
  const box = marker.getBoundingClientRect();
  return {
    top: box.y, height: box.height,
    split: Boolean(marker.querySelector('.card-icon--second-yellow')),
    // The icon's own text; each marker also holds its (hidden) minute label.
    emoji: [...marker.childNodes]
      .filter(node => !node.classList?.contains('timeline-minute'))
      .map(node => node.textContent).join('').trim(),
  };
}));

test.describe('soccer timeline cards', () => {
  test('draws the second yellow as a split card, and the other cards as emoji', async ({ page }) => {
    await openTimelineAfterSendingOff(page);
    await expect(page.locator('.soccer-timeline-away .card-icon--second-yellow')).toHaveCount(1);
    const markers = await awayMarkers(page);
    expect(markers.filter(marker => marker.emoji === '🟨')).toHaveLength(2);
    expect(markers.filter(marker => marker.split)).toHaveLength(1);
  });

  test('puts the split card on the same line, and in the same size box, as the emoji markers', async ({ page }) => {
    await openTimelineAfterSendingOff(page);
    const markers = await awayMarkers(page);
    const card = markers.find(marker => marker.split);
    const emoji = markers.filter(marker => !marker.split && marker.emoji.length > 0);
    expect(emoji.length).toBeGreaterThan(1);
    for (const marker of emoji) {
      expect(Math.abs(marker.top - card.top)).toBeLessThan(1);
      expect(Math.abs(marker.height - card.height)).toBeLessThan(1);
    }
  });

  test('draws the split card at the size of the emoji cards', async ({ page }) => {
    await openTimelineAfterSendingOff(page);
    const sizes = await page.evaluate(() => {
      const split = document.querySelector('.soccer-timeline-away .card-icon--second-yellow').getBoundingClientRect();
      const fontPx = parseFloat(getComputedStyle(document.querySelector('.soccer-timeline-away .timeline-event')).fontSize);
      return { width: split.width / fontPx, height: split.height / fontPx };
    });
    // The yellow and red card emoji are about 0.99em square in the app's font.
    expect(sizes.width).toBeCloseTo(0.99, 1);
    expect(sizes.height).toBeCloseTo(0.985, 1);
  });

  test('has no browser tooltip of its own, and opens the same popup as the other markers when clicked', async ({ page }) => {
    await openTimelineAfterSendingOff(page);
    const card = page.locator('.soccer-timeline-away .card-icon--second-yellow');
    expect(await card.evaluate(element => element.closest('[title]') === null)).toBe(true);
    await card.click();
    const popup = page.locator('.timeline-popup');
    await expect(popup).toHaveCount(1);
    await expect(popup).toContainText('Second yellow card');

    // And a plain yellow card's marker behaves the same way.
    await page.mouse.click(5, 5);
    await page.locator('.soccer-timeline-away .timeline-event').first().click();
    await expect(page.locator('.timeline-popup')).toContainText('yellow card');
  });
});

test.describe('soccer timeline popups', () => {
  // The busiest moment of the recorded match (after the 90'+4' goal): the most markers, and goals whose
  // commentary is a long sentence.
  const openBusy = async (page, { detail }) => {
    await page.setViewportSize({ width: 1300, height: 900 });
    await page.goto('./?demo=true&games=mls&speed=30');
    await page.getByTestId('demo-controls').waitFor();
    await page.getByTitle('Play / pause').click();
    for (let goal = 0; goal < 4; goal += 1) await page.getByTitle('Next goal').click();
    if (detail) await page.locator('button:has-text("🔎")').first().click();
    await expect(page.locator('.timeline-event').first()).toBeVisible();
    await page.waitForTimeout(600);
  };

  // Opens each marker in turn (a click event on the marker itself, so overlapping neighbours cannot
  // take it) and measures the popup against what can show it.
  const measureEveryPopup = page => page.evaluate(async () => {
    const markers = [...document.querySelector('.soccer-timeline-outer').querySelectorAll('.timeline-event')];
    const span = element => {
      let left = 0;
      let right = document.documentElement.clientWidth;
      for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
        if (getComputedStyle(node).overflowX !== 'visible') {
          const box = node.getBoundingClientRect();
          left = Math.max(left, box.left);
          right = Math.min(right, box.right);
        }
      }
      return { left, right };
    };
    const results = [];
    for (const marker of markers) {
      document.body.click();
      marker.click();
      await new Promise(resolve => requestAnimationFrame(resolve));
      const popup = marker.querySelector('.timeline-popup');
      if (!popup) continue;
      const box = popup.getBoundingClientRect();
      const visible = span(popup);
      const font = parseFloat(getComputedStyle(popup).fontSize);
      results.push({
        text: popup.textContent.slice(0, 30),
        insideBy: Math.min(box.left - visible.left, visible.right - box.right),
        widthEm: box.width / font,
        clippedText: popup.scrollWidth > popup.clientWidth + 1,
        lines: Math.round(box.height / (parseFloat(getComputedStyle(popup).lineHeight) || font * 1.5)),
      });
    }
    return results;
  });

  for (const [view, detail] of [['detail view', true], ['live tile', false]]) {
    test(`keeps every popup fully inside what can show it in the ${view}`, async ({ page }) => {
      await openBusy(page, { detail });
      const popups = await measureEveryPopup(page);
      expect(popups.length).toBeGreaterThan(10);
      for (const popup of popups) {
        expect(popup.insideBy, `popup "${popup.text}" is inside`).toBeGreaterThanOrEqual(0);
        expect(popup.clippedText, `popup "${popup.text}" shows all its text`).toBe(false);
        expect(popup.widthEm).toBeLessThanOrEqual(28.5);
      }
    });
  }

  test('wraps a long description instead of running off the tile', async ({ page }) => {
    await openBusy(page, { detail: true });
    const popups = await measureEveryPopup(page);
    const goal = popups.find(popup => popup.text.startsWith("74'"));
    expect(goal.lines).toBeGreaterThan(1);
    expect(goal.lines).toBeLessThanOrEqual(6);
  });

  test('shows the popup of an early marker in full, where it used to be cut off on the left', async ({ page }) => {
    await openBusy(page, { detail: true });
    const early = (await measureEveryPopup(page)).find(popup => popup.text.startsWith("12'"));
    expect(early.insideBy).toBeGreaterThanOrEqual(0);
    expect(early.clippedText).toBe(false);
  });

  test('keeps the popup of a late marker in full, where it used to be cut off on the right', async ({ page }) => {
    await openBusy(page, { detail: true });
    const late = (await measureEveryPopup(page)).find(popup => popup.text.startsWith("75'"));
    expect(late.insideBy).toBeGreaterThanOrEqual(0);
    expect(late.clippedText).toBe(false);
  });
});
