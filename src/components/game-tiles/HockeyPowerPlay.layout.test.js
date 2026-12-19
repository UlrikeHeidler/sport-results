import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// jsdom has no layout; e2e/hockey-power-play.spec.js measures it in a browser. This pins the CSS it depends on.
const css = readFileSync(resolve(__dirname, 'GameTiles.hockey.css'), 'utf8');

// Body of the first top-level rule with exactly this selector.
const rule = (selector) => {
  const start = css.search(new RegExp(String.raw`^${selector.replaceAll('.', String.raw`\.`)}\s*\{`, 'm'));
  if (start < 0) return '';
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
};

describe('hockey power-play marker layout', () => {
  it('keeps the logo stack as tall as the logo, so the team row does not grow', () => {
    const stack = rule('.team-logo-pp-stack');
    expect(stack).toMatch(/position:\s*relative/);
    expect(stack).not.toMatch(/flex-direction:\s*column/);
    expect(stack).not.toMatch(/\bgap:/);
  });

  it('takes the marker out of the layout, hanging below the logo', () => {
    const marker = rule('.team-logo-pp-stack .power-play-marker');
    expect(marker).toMatch(/position:\s*absolute/);
    expect(marker).toMatch(/top:\s*calc\(100%/);
  });

  it('has a slimmer marker for the compact phone tile, which has little room under the logo', () => {
    expect(css).toMatch(/@media \(max-width: 480px\) and \(orientation: portrait\)\s*\{[^@]*\.power-play-marker\s*\{[^}]*height:\s*1\dpx/);
  });
});
