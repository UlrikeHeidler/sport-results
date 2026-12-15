import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'TeamInfo.css'), 'utf8');

describe('timeout dots in dark mode', () => {
  it('keeps black dots in light mode', () => {
    expect(css).toMatch(/\.timeout-circle\.available\s*\{\s*background:\s*#000;/);
  });

  it.each(['.timeout-circle', '.timeout-circle.available'])('%s has a light dark-mode override', (sel) => {
    const escaped = sel.replace(/\./g, '\.');
    expect(css).toMatch(new RegExp(String.raw`\[data-theme="dark"\]\s+${escaped}\s*\{[^}]*#e5e7eb`));
  });
});
