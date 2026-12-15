import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/components/InfoModal.css'), 'utf8');

describe('info modal accent colour', () => {
  it('defines its own blue accent', () => {
    const value = css.match(/--info-accent:\s*#([0-9a-f]{6})/i)?.[1] ?? '';
    expect(value).not.toBe('');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(g);
    expect(b).toBeGreaterThan(r + 60); // clearly blue, not green
  });

  it('does not use the global (green) --accent-color anywhere', () => {
    expect(css).not.toMatch(/var\(--accent-color/);
  });
});
