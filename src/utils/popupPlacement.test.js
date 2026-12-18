import { afterEach, describe, expect, it } from 'vitest';
import { POPUP_MARGIN, roomBetween, shiftInside, visibleSpan } from './popupPlacement';

const BOUNDS = { left: 20, right: 644 };

describe('roomBetween', () => {
  it('is the width between the bounds, less a margin on each side', () => {
    expect(roomBetween(BOUNDS)).toBe(624 - 2 * POPUP_MARGIN);
    expect(roomBetween(BOUNDS, 0)).toBe(624);
    expect(roomBetween(BOUNDS, 10)).toBe(604);
  });

  it.each([
    [{ left: 100, right: 100 }], [{ left: 100, right: 90 }], [{ left: 0, right: 8 }],
    [null], [undefined], [{}], [{ left: Number.NaN, right: 10 }], [{ left: 0, right: Infinity }], ['x'], [5],
  ])('is 0 when there is no usable room (%j)', bounds => {
    expect(roomBetween(bounds)).toBe(0);
  });

  it('falls back to the default margin for a nonsense margin', () => {
    for (const margin of [Number.NaN, 'big', null, undefined, {}]) {
      expect(roomBetween(BOUNDS, margin)).toBe(624 - 2 * POPUP_MARGIN);
    }
  });
});

describe('shiftInside', () => {
  it('leaves a popup that already fits where it is', () => {
    expect(shiftInside({ left: 100, right: 400 }, BOUNDS)).toBe(0);
    expect(shiftInside({ left: 20 + POPUP_MARGIN, right: 644 - POPUP_MARGIN }, BOUNDS)).toBe(0);
  });

  it('moves a popup that sticks out on the left to the right, just far enough', () => {
    expect(shiftInside({ left: -56, right: 244 }, BOUNDS)).toBe(20 + POPUP_MARGIN + 56);
  });

  it('moves a popup that sticks out on the right to the left, just far enough', () => {
    expect(shiftInside({ left: 400, right: 700 }, BOUNDS)).toBe(-(700 - (644 - POPUP_MARGIN)));
  });

  it('lines up with the left edge when the popup is wider than the room', () => {
    expect(shiftInside({ left: -300, right: 900 }, BOUNDS)).toBe(20 + POPUP_MARGIN + 300);
    expect(shiftInside({ left: 500, right: 1700 }, BOUNDS)).toBe(20 + POPUP_MARGIN - 500);
  });

  it('puts the popup inside the bounds after the shift, wherever it started', () => {
    for (let left = -2000; left <= 2000; left += 137) {
      for (const width of [10, 150, 400, 700]) {
        const shift = shiftInside({ left, right: left + width }, BOUNDS);
        const moved = { left: left + shift, right: left + width + shift };
        expect(moved.left).toBeGreaterThanOrEqual(BOUNDS.left + POPUP_MARGIN - 1e-9);
        if (width <= 624 - 2 * POPUP_MARGIN) expect(moved.right).toBeLessThanOrEqual(BOUNDS.right - POPUP_MARGIN + 1e-9);
      }
    }
  });

  it.each([
    [null, BOUNDS], [undefined, BOUNDS], [{}, BOUNDS], [{ left: Number.NaN, right: 5 }, BOUNDS],
    [{ left: 0, right: 100 }, null], [{ left: 0, right: 100 }, {}], [{ left: 0, right: 100 }, { left: 50, right: 50 }],
    [{ left: 0, right: 100 }, { left: 90, right: 10 }], [{ left: 0, right: 100 }, { left: Infinity, right: 5 }],
    ['x', 'y'], [7, 8],
  ])('does not move anything on unusable input (%j, %j)', (rect, bounds) => {
    expect(shiftInside(rect, bounds)).toBe(0);
  });

  it.each([
    [0, BOUNDS], ['', BOUNDS], [false, BOUNDS], [[], BOUNDS], [() => 0, BOUNDS],
    [{ left: 0, right: 100 }, 0], [{ left: 0, right: 100 }, ''], [{ left: 0, right: 100 }, false], [{ left: 0, right: 100 }, []],
    [0, 0], [null, null], [undefined, undefined],
  ])('treats falsy and non-box values as unusable (%j, %j)', (rect, bounds) => {
    expect(shiftInside(rect, bounds)).toBe(0);
  });

  it.each([0, '', false, [], () => 0, 0n, Symbol('x')])(
    'roomBetween has no room for the falsy or non-box value %s',
    (bounds) => {
      expect(roomBetween(bounds)).toBe(0);
    },
  );

  it('copes with absurd sizes', () => {
    expect(Number.isFinite(shiftInside({ left: -1e15, right: 1e15 }, BOUNDS))).toBe(true);
    expect(Number.isFinite(shiftInside({ left: 1e15, right: 1e15 + 5 }, BOUNDS))).toBe(true);
  });
});

describe('visibleSpan', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  const stub = (element, box) => {
    element.getBoundingClientRect = () => ({ left: box.left, right: box.right, top: 0, bottom: 0, width: box.right - box.left, height: 0 });
  };

  it('is the screen when nothing clips', () => {
    const outer = document.createElement('div');
    const inner = document.createElement('span');
    outer.appendChild(inner);
    document.body.appendChild(outer);
    const span = visibleSpan(inner);
    expect(span.left).toBe(0);
    expect(span.right).toBe(document.documentElement.clientWidth);
  });

  it('is narrowed by every clipping ancestor, to the tightest of them', () => {
    const wide = document.createElement('div');
    const narrow = document.createElement('div');
    const plain = document.createElement('div');
    const leaf = document.createElement('span');
    wide.style.overflowX = 'auto';
    narrow.style.overflowX = 'hidden';
    stub(wide, { left: 10, right: 5000 });
    stub(narrow, { left: 40, right: 400 });
    wide.appendChild(narrow); narrow.appendChild(plain); plain.appendChild(leaf);
    document.body.appendChild(wide);
    const span = visibleSpan(leaf);
    expect(span.left).toBe(40);
    expect(span.right).toBeLessThanOrEqual(400);
  });

  it('ignores ancestors that let overflow show', () => {
    const outer = document.createElement('div');
    const leaf = document.createElement('span');
    outer.style.overflowX = 'visible';
    stub(outer, { left: 500, right: 600 });
    outer.appendChild(leaf);
    document.body.appendChild(outer);
    expect(visibleSpan(leaf).left).toBe(0);
  });

  it.each([null, undefined, {}])('copes with %j', element => {
    expect(() => visibleSpan(element)).not.toThrow();
  });
});
