import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8');

describe('"@" between the teams', () => {
  it('has a narrow horizontal margin of 0.2rem', () => {
    const body = css.match(/^\.vs\s*\{([^}]*)\}/m)?.[1] ?? '';
    expect(body).toMatch(/margin:\s*0 0\.2rem\s*;/);
  });
});
