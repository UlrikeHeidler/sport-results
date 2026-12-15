import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('refresh info box in dark mode', () => {
  const rule = css.match(/\[data-theme="dark"\] \.refresh-info\s*\{([^}]*)\}/)?.[1] ?? '';

  it('has a dark override with a translucent blue fill, a border and light text', () => {
    expect(rule, 'missing dark override for .refresh-info').not.toBe('');
    const fill = rule.match(/background:\s*rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
    expect(fill).not.toBeNull();
    expect(Number(fill[3])).toBeGreaterThan(Number(fill[1]) + 100); // blue
    expect(Number(fill[4])).toBeLessThan(0.5); // translucent, never a bright block
    expect(rule).toMatch(/border:\s*1px solid/);
    const text = rule.match(/color:\s*#([0-9a-f]{6})/i)?.[1] ?? '000000';
    const luminance = [0, 2, 4].reduce((sum, i) => sum + parseInt(text.slice(i, i + 2), 16), 0) / 3;
    expect(luminance).toBeGreaterThan(128); // light text on the dark surface
  });

  it('is a single base rule, so the light styling cannot silently diverge', () => {
    expect(css.match(/^\.refresh-info\s*\{/gm)).toHaveLength(1);
  });
});

describe('settings option hover in dark mode', () => {
  it.each(['.team-option:hover'])('%s gets a blue tint, not the light grey', selector => {
    const rule = css.match(new RegExp(`\\[data-theme="dark"\\] ${selector.replace(/[.:]/g, '\\$&')}[^{]*\\{([^}]*)\\}`));
    expect(rule, `missing dark override for ${selector}`).not.toBeNull();
    const match = rule[1].match(/background:\s*rgba\(\s*(\d+),\s*(\d+),\s*(\d+)/);
    expect(match).not.toBeNull();
    const [r, , b] = match.slice(1).map(Number);
    expect(b).toBeGreaterThan(r + 100); // clearly blue, never a light grey
  });
});

describe('refresh interval segmented control', () => {
  it('has no background on hover, so it cannot wash out light text in dark mode', () => {
    const hover = css.match(/\.refresh-option:hover\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(hover).not.toBe('');
    expect(hover).not.toMatch(/background/);
  });

  it('marks the selected option with the accent fill and keeps the radios in the DOM', () => {
    expect(css).toMatch(/\.refresh-option:has\(input:checked\)\s*\{[^}]*background:\s*#667eea/);
    expect(css).toMatch(/\.refresh-option input\s*\{[^}]*opacity:\s*0/);
  });
});
