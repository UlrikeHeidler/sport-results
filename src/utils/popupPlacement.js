/**
 * Keeping a popup inside the area that can actually show it. All positions are in px, in the page's
 * coordinates (what getBoundingClientRect reports).
 */

export const POPUP_MARGIN = 6;

const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);

/** The width a popup may use between `bounds` with a margin on each side, or 0 when there is none. */
export const roomBetween = (bounds, margin = POPUP_MARGIN) => {
  if (!bounds || !isFiniteNumber(bounds.left) || !isFiniteNumber(bounds.right)) return 0;
  const room = bounds.right - bounds.left - 2 * (isFiniteNumber(margin) ? margin : POPUP_MARGIN);
  return room > 0 ? room : 0;
};

/**
 * How far to move a popup sideways (px, positive = to the right) to bring it inside `bounds`.
 * A popup that cannot fit is lined up with the left edge, so its beginning is the part that shows.
 */
export const shiftInside = (rect, bounds, margin = POPUP_MARGIN) => {
  // Null or undefined are ruled out first, so every property read below is on a real value.
  if (!rect || !bounds) return 0;
  if (!isFiniteNumber(rect.left) || !isFiniteNumber(rect.right)) return 0;
  if (!isFiniteNumber(bounds.left) || !isFiniteNumber(bounds.right) || bounds.right <= bounds.left) return 0;
  const gap = isFiniteNumber(margin) ? margin : POPUP_MARGIN;
  const leftLimit = bounds.left + gap;
  const rightLimit = bounds.right - gap;

  if (rect.right - rect.left > rightLimit - leftLimit) return leftLimit - rect.left;
  if (rect.left < leftLimit) return leftLimit - rect.left;
  if (rect.right > rightLimit) return rightLimit - rect.right;
  return 0;
};

/**
 * The horizontal span in which `element` is visible: the screen, narrowed by every ancestor that
 * clips what overflows it (overflow hidden, scroll, auto or clip).
 */
export const visibleSpan = element => {
  let left = 0;
  let right = document.documentElement.clientWidth;
  for (let node = element?.parentElement; node && node !== document.body; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowX;
    if (overflow && overflow !== 'visible') {
      const box = node.getBoundingClientRect();
      left = Math.max(left, box.left);
      right = Math.min(right, box.right);
    }
  }
  return { left, right };
};
