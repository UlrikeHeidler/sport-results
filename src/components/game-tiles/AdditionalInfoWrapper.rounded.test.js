import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'GameTiles.css'), 'utf8');
const body = (selector) => css.match(new RegExp(String.raw`^${selector}\s*\{([^}]*)\}`, 'm'))?.[1] ?? '';

describe('additional info wrapper corners', () => {
  it('is rounded like the basketball graph (6px), and its info box inherits that', () => {
    expect(body(String.raw`\.additional-info-wrapper`)).toMatch(/border-radius:\s*6px/);
    expect(body(String.raw`\.additional-info-wrapper > \*`)).toMatch(/border-radius:\s*inherit/);
  });

  it('does not clip with overflow, so the soccer popups that reach out of the box stay visible', () => {
    expect(body(String.raw`\.additional-info-wrapper`)).not.toMatch(/overflow/);
    expect(body(String.raw`\.additional-info-wrapper > \*`)).not.toMatch(/overflow/);
  });
});
