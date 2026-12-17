import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoccerTimeline } from './SoccerTimeline';

// jsdom has no layout, so the geometry is supplied: the popup's own box and the box of the pane that
// clips it. A real browser checks the result for real (e2e/soccer-timeline.spec.js).
const home = { id: 'home', name: 'Home FC' };
const away = { id: 'away', name: 'Away FC' };
const DESCRIPTION = 'Substitution, Home FC. Doucouré replaces Diani.';
const timelineOf = (description = DESCRIPTION) => [
  { minute: "12'", type: { text: 'Substitution' }, team: 'home', description },
];

describe('SoccerTimeline popup placement', () => {
  let popupBox;
  let paneBox;

  beforeEach(() => {
    popupBox = { left: 100, right: 400 };
    paneBox = { left: 0, right: 600 };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box() {
      const source = this.classList?.contains('timeline-popup') ? popupBox
        : this.dataset?.testid === 'pane' ? paneBox
          : { left: 0, right: 0 };
      return { ...source, top: 0, bottom: 0, x: source.left, y: 0, width: source.right - source.left, height: 0 };
    });
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, get: () => 1000 });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete document.documentElement.clientWidth;
  });

  const open = (timeline = timelineOf(), { clipped = true } = {}) => {
    const tree = (
      <div data-testid="pane" style={clipped ? { overflowX: 'hidden' } : undefined}>
        <SoccerTimeline timeline={timeline} homeTeam={home} awayTeam={away} />
      </div>
    );
    const view = render(tree);
    fireEvent.click(view.container.querySelector('.timeline-event'));
    return { ...view, popup: view.container.querySelector('.timeline-popup') };
  };

  it('moves a popup that sticks out on the left just far enough to the right', () => {
    popupBox = { left: -50, right: 250 };
    const { popup } = open();
    expect(popup.style.transform).toBe('translateX(calc(-50% + 56px))');
  });

  it('moves a popup that sticks out on the right just far enough to the left', () => {
    popupBox = { left: 400, right: 700 };
    const { popup } = open();
    expect(popup.style.transform).toBe('translateX(calc(-50% + -106px))');
  });

  it('leaves a popup that already fits where the stylesheet puts it', () => {
    const { popup } = open();
    expect(popup.style.transform).toBe('');
  });

  it('lines a popup that is wider than the room up with the left edge', () => {
    popupBox = { left: -300, right: 900 };
    const { popup } = open();
    expect(popup.style.transform).toBe('translateX(calc(-50% + 306px))');
  });

  it('lets the text wrap within the room there is, and never wider than the usual maximum', () => {
    const { popup } = open();
    expect(popup.style.maxWidth).toBe('min(28em, 588px)');
  });

  it('measures against the screen when nothing clips', () => {
    popupBox = { left: 900, right: 1200 };
    const { popup } = open(timelineOf(), { clipped: false });
    expect(popup.style.maxWidth).toBe('min(28em, 988px)');
    expect(popup.style.transform).toBe('translateX(calc(-50% + -206px))');
  });

  it('places it again when the window is resized', () => {
    const { popup } = open();
    expect(popup.style.transform).toBe('');
    popupBox = { left: 500, right: 800 };
    paneBox = { left: 0, right: 600 };
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(popup.style.transform).toBe('translateX(calc(-50% + -206px))');
  });

  it('stops listening for resizes once the popup is closed', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { container } = open();
    fireEvent.click(container.querySelector('.timeline-event'));
    expect(container.querySelector('.timeline-popup')).toBeNull();
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
  });

  it('does nothing, and does not fail, where there is nothing to measure', () => {
    popupBox = { left: 0, right: 0 };
    paneBox = { left: 0, right: 0 };
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, get: () => 0 });
    const { popup } = open();
    expect(popup.style.transform).toBe('');
    expect(popup.style.maxWidth).toBe('');
    expect(popup).toHaveTextContent(DESCRIPTION);
  });

  it('keeps the popup a plain description, however hostile the text is', () => {
    const markup = '<img src=x onerror=alert(1)><script>alert(1)</script>';
    popupBox = { left: -50, right: 250 };
    const { popup, container } = open(timelineOf(`${markup} ${'y'.repeat(100_000)}`));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(popup.textContent.startsWith("12'")).toBe(true);
    expect(popup.style.transform).toMatch(/^translateX\(calc\(-50% \+ -?\d+px\)\)$/);
  });

  it.each([null, undefined, '', 0])('copes with a missing description (%s)', description => {
    const { popup } = open(timelineOf(description));
    expect(popup).toHaveTextContent("12'");
  });

  it.each([
    { left: Number.NaN, right: 5 }, { left: undefined, right: undefined }, { left: 5, right: Number.POSITIVE_INFINITY },
  ])('does not move the popup when its measured box is unusable (%j)', box => {
    popupBox = box;
    const { popup } = open();
    expect(popup.style.transform).toBe('');
  });
});

describe('timeline popup styles', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/components/game-tiles/GameTiles.soccer.css'), 'utf8').replace(/\r\n/g, '\n');
  const start = css.indexOf('.timeline-popup {');
  const rule = css.slice(start, css.indexOf('}', start));

  it('lets the text wrap instead of running off the tile', () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(rule).toMatch(/white-space:\s*normal/);
    expect(rule).not.toMatch(/white-space:\s*nowrap/);
    expect(rule).toMatch(/width:\s*max-content/);
    expect(rule).toMatch(/max-width:\s*28em/);
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('cuts a very long description after a few lines', () => {
    expect(rule).toMatch(/-webkit-line-clamp:\s*6/);
    expect(rule).toMatch(/overflow:\s*hidden/);
  });

  it('keeps the popup out of the way of clicks', () => {
    expect(rule).toMatch(/pointer-events:\s*none/);
  });
});
