import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// jsdom has no layout, so the behaviour is checked in a real browser by e2e/soccer-scorers.spec.js.
// This pins the CSS rules that behaviour depends on, so a later edit cannot quietly undo them.
const css = readFileSync(resolve(process.cwd(), 'src/components/game-tiles/GameTiles.soccer.css'), 'utf8');
const rule = selector => {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} rule exists`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
};

describe('soccer scorer list styles', () => {
  it('has two columns that grow to their content and then share what is left', () => {
    const list = rule('.soccer-scorers');
    expect(list).toMatch(/display:\s*grid/);
    expect(list).toMatch(/grid-template-columns:\s*minmax\(0,\s*max-content\)\s+minmax\(0,\s*max-content\)/);
    expect(list).toMatch(/justify-content:\s*space-between/);
  });

  it('always keeps a gap between the two columns', () => {
    expect(rule('.soccer-scorers')).toMatch(/column-gap:\s*(?!0[a-z%]*;)[\d.]+(rem|px|em)/);
  });

  it('no longer caps an entry at a fixed number of characters', () => {
    expect(rule('.scorer-entry')).not.toMatch(/max-width:\s*\d+ch/);
    expect(rule('.scorer-entry-text')).not.toMatch(/max-width:\s*\d+ch/);
    expect(css).not.toMatch(/\d+ch/);
  });

  it('lets an entry shrink, and cuts only what does not fit with an ellipsis', () => {
    expect(rule('.scorer-entry')).toMatch(/min-width:\s*0/);
    expect(rule('.scorer-entry')).toMatch(/max-width:\s*100%/);
    const text = rule('.scorer-entry-text');
    expect(text).toMatch(/overflow:\s*hidden/);
    expect(text).toMatch(/text-overflow:\s*ellipsis/);
    expect(text).toMatch(/white-space:\s*nowrap/);
    expect(rule('.scorer-col')).toMatch(/min-width:\s*0/);
  });

  it('gives the popup its own width, capped to the screen, instead of the width of a narrow entry', () => {
    const popup = rule('.scorer-popup');
    expect(popup).toMatch(/width:\s*max-content/);
    expect(popup).toMatch(/max-width:\s*min\(\d+px,\s*\d+vw\)/);
  });
});
