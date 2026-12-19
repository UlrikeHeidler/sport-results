import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'GameTiles.soccer.css'), 'utf8');

const ruleOf = (selector) =>
  css.match(new RegExp(String.raw`\[data-theme="dark"\]\s+${selector.replace('.', '\\.')}\s*\{([^}]*)\}`))?.[1] ?? '';

// Relative luminance of a #rrggbb colour, 0 (black) .. 1 (white).
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('soccer tile dark mode', () => {
  it.each(['.soccer-info', '.soccer-scorers', '.scorer-entry', '.timeline-minute'])(
    '%s has a dark-theme override', (selector) => {
      expect(ruleOf(selector)).not.toBe('');
    });

  it('draws the pitch background in dark colours only', () => {
    const colours = ruleOf('.soccer-info').match(/#[0-9a-f]{6}\b/gi) ?? [];
    expect(colours.length).toBeGreaterThanOrEqual(2);
    for (const colour of colours) expect(luminance(colour), colour).toBeLessThan(0.15);
  });

  it('keeps scorer text light enough to read on the dark background', () => {
    const colour = ruleOf('.scorer-entry').match(/color:\s*(#[0-9a-f]{6})/i)?.[1];
    expect(colour).toBeDefined();
    expect(luminance(colour)).toBeGreaterThan(0.6);
  });

  it('anchors the team logos to the left edge of the timeline box, not to a fixed offset', () => {
    const rule = css.match(/^\.soccer-timeline-logos\s*\{([^}]*)\}/m)?.[1] ?? '';
    expect(rule).toMatch(/position:\s*absolute/);
    expect(rule).toMatch(/right:\s*calc\(100%\s*\+\s*4\.35%/);
    expect(rule).not.toMatch(/margin-left/);
  });

  it('leaves the light-theme pitch background untouched', () => {
    expect(css).toMatch(/^\.soccer-info\s*\{[^}]*#F5FFE6/m);
  });
});
