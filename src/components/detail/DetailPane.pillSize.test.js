import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const detailCss = readFileSync(resolve(__dirname, 'DetailPane.css'), 'utf8');
const indexCss = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');

const declarations = (css, selector) => {
  const block = css.match(new RegExp(String.raw`(?:^|\n)${selector.replace('.', String.raw`\.`)}\s*\{([^}]*)\}`));
  expect(block, `${selector} rule not found`).not.toBeNull();
  return Object.fromEntries(
    block[1].split(';')
      .map(line => line.replace(/\/\*.*?\*\//g, '').trim())
      .filter(Boolean)
      .map(line => {
        const index = line.indexOf(':');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
      })
  );
};

describe('league pill size', () => {
  it.each(['padding', 'font-size', 'font-weight', 'border-radius'])(
    'detail view uses the same %s as the tile pill',
    (property) => {
      const tile = declarations(indexCss, '.league-badge');
      const detail = declarations(detailCss, '.detail-pane-league');
      expect(detail[property]).toBe(tile[property]);
    }
  );

  it('does not inherit extra letter-spacing from the label around it', () => {
    expect(declarations(detailCss, '.detail-pane-league')['letter-spacing']).toBe('normal');
  });
});
