import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dir = resolve(__dirname);
const css = readFileSync(resolve(dir, 'GameTiles.basketball.css'), 'utf8');
const jsx = readFileSync(resolve(dir, 'BasketballGameTile.jsx'), 'utf8');

const classes = [
  'win-prob-svg', 'win-prob-area-home', 'win-prob-area-away',
  'win-prob-line', 'win-prob-axis', 'win-prob-tick', 'basketball-info',
];

describe('basketball win-probability graph dark mode', () => {
  it.each(classes)('%s has a dark-theme override', (cls) => {
    expect(css).toMatch(new RegExp(String.raw`\[data-theme="dark"\]\s+\.${cls}\s*\{`));
  });

  it('draws the time labels as HTML, because SVG text would be stretched with the graph', () => {
    const graph = jsx.slice(jsx.indexOf('className="win-prob-graph"'), jsx.indexOf('</svg>'));
    expect(graph).toMatch(/preserveAspectRatio="none"/);
    expect(graph).not.toMatch(/<text[\s>]/);
    expect(jsx).toMatch(/<span[^>]*className=\{`win-prob-tick/);
    const tick = css.match(/^\.win-prob-tick\s*\{([^}]*)\}/m)?.[1] ?? '';
    expect(tick).toMatch(/position:\s*absolute/);
    expect(tick).toMatch(/font-size:\s*9px/);
    expect(tick).not.toMatch(/\bfill:/);
  });

  it('reserves its own row under the plot for the labels, and drops an end label that would overlap', () => {
    expect(jsx).toMatch(/const height = 56;/); // the graph itself does not grow
    expect(jsx).toMatch(/const labelRow = 1\d;/);
    expect(jsx).toMatch(/const plotHeight = height - padTop - labelRow;/);
    // No baseline gap under the SVG, so the labels stay inside the drawn border.
    expect(css).toMatch(/\.win-prob-svg\s*\{[^}]*display:\s*block/);
    expect(css).toMatch(/\.win-prob-svg\s*\{[^}]*box-sizing:\s*border-box/);
    expect(jsx).not.toMatch(/height - 2 \* pad/);
    expect(jsx).toMatch(/end - lastTickTime >= 120/);
    // Only the dashed 50/50 centre line uses the axis class; the labels have no tick marks.
    const graph = jsx.slice(jsx.indexOf('className="win-prob-graph"'), jsx.indexOf('</svg>'));
    expect(graph.match(/className="win-prob-axis"/g)).toHaveLength(1);
    expect(graph).toMatch(/<line[^>]*className="win-prob-axis"[^>]*strokeDasharray/);
  });

  it('has no padding on the info box, in either theme', () => {
    const base = css.match(/^\.basketball-info\s*\{([^}]*)\}/m)?.[1] ?? '';
    expect(base).toMatch(/padding:\s*0\s*;/);
    // Every rule that targets the box itself (not its children) sets no non-zero padding.
    const rules = [...css.matchAll(/(?:\[data-theme="dark"\]\s+)?\.basketball-info\s*\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, body] of rules) {
      for (const [, value] of body.matchAll(/padding[\w-]*:\s*([^;]+);/g)) {
        expect(value.trim()).toMatch(/^0(px|rem)?$/);
      }
    }
  });

  it('does not hard-code light colours in the SVG markup', () => {
    const graph = jsx.slice(jsx.indexOf('className="win-prob-graph"'), jsx.indexOf('</svg>'));
    expect(graph).not.toMatch(/#f8f9fa|#e3eafe|#ffd6d6|stroke="#|fill="#|background:/i);
  });
});
