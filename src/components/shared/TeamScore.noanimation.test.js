import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});

describe('score change animation is removed', () => {
  const cssFiles = walk(resolve(__dirname, '..', '..')).filter((f) => f.endsWith('.css'));

  it.each(cssFiles.map((f) => [f.split('src')[1], f]))('%s has no score-change animation', (_name, file) => {
    const css = readFileSync(file, 'utf8');
    expect(css).not.toMatch(/\.score-changed|\.score-highlight|@keyframes\s+(scoreChange|scoreHighlight)/);
  });
});
