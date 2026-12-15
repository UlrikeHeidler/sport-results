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

  it('does not hard-code light colours in the SVG markup', () => {
    const graph = jsx.slice(jsx.indexOf('className="win-prob-graph"'), jsx.indexOf('</svg>'));
    expect(graph).not.toMatch(/#f8f9fa|#e3eafe|#ffd6d6|stroke="#|fill="#|background:/i);
  });
});
