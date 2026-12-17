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
});
