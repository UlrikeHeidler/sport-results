import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'HockeyRink.css'), 'utf8');

describe('hockey rink legend', () => {
  it('is centred horizontally under the (centred) rink', () => {
    const rule = css.match(/\.hockey-rink-legend\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/display:\s*flex/);
    expect(rule).toMatch(/justify-content:\s*center/);
  });

  it('the rink container itself stays centred', () => {
    const rule = css.match(/\.hockey-rink-container\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/margin:\s*0 auto/);
  });
});

describe('hockey legend circle size', () => {
  it('matches the 14px basketball legend circles', () => {
    const rule = css.match(/\.rink-legend-dot\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/width:\s*14px/);
    expect(rule).toMatch(/height:\s*14px/);
    expect(rule).toMatch(/border-radius:\s*50%/);
  });
});
