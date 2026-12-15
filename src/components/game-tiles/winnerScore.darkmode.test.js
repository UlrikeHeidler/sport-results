import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '..', '..', 'index.css'), 'utf8');

describe('final game score colours', () => {
  it('light mode is unchanged: winner #333, loser #999', () => {
    expect(css).toMatch(/\n\.game-tile\.final \.team\.winner \.team-score\s*\{\s*color:\s*#333;/);
    expect(css).toMatch(/\.game-tile\.final \.team-score\s*\{\s*color:\s*#999;/);
  });

  it('dark mode makes the winner the bright score, not the dimmest', () => {
    expect(css).toMatch(
      /\[data-theme="dark"\] \.game-tile\.final \.team\.winner \.team-score\s*\{\s*color:\s*var\(--score-color\);/
    );
    expect(css).toMatch(/\[data-theme="dark"\]\s*\{[^}]*--score-color:\s*#ffffff/);
  });
});
