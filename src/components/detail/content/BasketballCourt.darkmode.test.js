import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'BasketballCourt.css'), 'utf8');
const jsx = readFileSync(resolve(__dirname, 'BasketballCourt.jsx'), 'utf8');

describe('basketball court markers in dark mode', () => {
  it('keeps the original near-black ink in light mode', () => {
    expect(css).toMatch(/\.bball-mark-ink,\s*\.bball-legend-ink\s*\{\s*stroke:\s*#1a1a1a;/);
  });

  it('never lightens the markers drawn on the (light) court floor', () => {
    expect(css).not.toMatch(/\[data-theme="dark"\]\s+\.bball-mark-ink/);
  });

  it('switches to a light ink in dark mode', () => {
    expect(css).toMatch(/\[data-theme="dark"\]\s+\.bball-legend-ink\s*\{\s*stroke:\s*#e5e7eb;/);
  });

  it('does not hard-code the dark ink on any marker', () => {
    expect(jsx).not.toMatch(/#1a1a1a/i);
    expect(jsx.match(/className="bball-mark-ink"/g)?.length).toBe(3);
    expect(jsx.match(/className="bball-legend-ink"/g)?.length).toBe(3);
  });
});

describe('basketball court marker sizes', () => {
  it('draws made, foul and turnover circles at the same outer diameter', () => {
    const radius = Number(jsx.match(/const MARKER_RADIUS = (\d+);/)?.[1]);
    expect(radius).toBeGreaterThan(0);
    expect(jsx).toMatch(/const TURNOVER_RING_RADIUS = MARKER_RADIUS - 1;/);
    expect(jsx).toMatch(/r = MARKER_RADIUS/);
    expect(jsx).toMatch(/r=\{MARKER_RADIUS\} fill="#e53e3e"/);
  });

  it('legend circles share one outer radius (filled 7, ring 6 + 1 for the stroke)', () => {
    const legend = jsx.slice(jsx.indexOf('className="bball-court-legend"'));
    expect(legend).toMatch(/<circle r="7" fill=\{MADE_SHOT_COLOR\}/);
    expect(legend).toMatch(/<circle r="7" fill="#e53e3e"/);
    expect(legend).toMatch(/<circle r="6" fill="none" className="bball-legend-ink"/);
  });
});
