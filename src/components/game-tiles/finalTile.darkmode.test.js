import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'GameTiles.css'), 'utf8').replaceAll('\r\n', '\n');

describe('finished game tiles in dark mode', () => {
  const all = [...css.matchAll(/\[data-theme="dark"\] \.game-tile(?:\.[\w-]+)?(?:,\s*\[data-theme="dark"\] \.game-tile(?:\.[\w-]+)?)*\s*\{([^}]*)\}/g)];

  it('has a dedicated, translucent grey fill for .final', () => {
    const finalRule = css.match(/\[data-theme="dark"\] \.game-tile\.final\s*\{([^}]*)\}/g)?.at(-1) ?? '';
    const fill = finalRule.match(/background-color:\s*rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
    expect(fill, 'missing final-tile fill').not.toBeNull();
    const [r, g, b, a] = fill.slice(1).map(Number);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(10); // neutral grey, no hue
    expect(a).toBeGreaterThan(0.02);
    expect(a).toBeLessThan(0.15); // slight, never a bright block
    expect(all.length).toBeGreaterThan(0);
  });

  it('comes after the shared transparent reset, so it wins at equal specificity', () => {
    const reset = css.indexOf('[data-theme="dark"] .game-tile.final {\n  background-color: transparent');
    const grey = css.lastIndexOf('[data-theme="dark"] .game-tile.final {');
    expect(reset).toBeGreaterThan(-1);
    expect(grey).toBeGreaterThan(reset);
  });

  it('leaves live and scheduled tiles transparent', () => {
    expect(css).toMatch(/\[data-theme="dark"\] \.game-tile\.scheduled,[\s\S]*?background-color:\s*transparent/);
  });
});
