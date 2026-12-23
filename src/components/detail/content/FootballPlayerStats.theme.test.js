import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const footballCss = readFileSync(resolve(__dirname, 'DetailContent.css'), 'utf8');
const hockeyCss = readFileSync(resolve(__dirname, 'HockeyTabs.css'), 'utf8');
const indexCss = readFileSync(resolve(__dirname, '../../../index.css'), 'utf8');

const normalize = (text) => text.replace(/\s+/g, ' ').trim();

// Map of "selector list" -> { property: value } for every plain rule in a stylesheet
const parseRules = (css) => {
  const rules = new Map();
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const declarations = Object.fromEntries(
      body.split(';').map(line => line.trim()).filter(Boolean).map(line => {
        const index = line.indexOf(':');
        return [line.slice(0, index).trim(), normalize(line.slice(index + 1))];
      })
    );
    rules.set(normalize(selector), declarations);
  }
  return rules;
};

const football = parseRules(footballCss);
const hockey = parseRules(hockeyCss);
const footballRules = [...football.keys()].filter(selector => selector.includes('football-player'));
const footballLayoutRules = new Set([
  '.football-player-table-wrap',
  '.football-player-table',
  '.football-player-number-column',
  '.football-player-name-column',
  '.football-player-table th:first-child, .football-player-table td:first-child',
  '.football-player-table th:nth-child(2), .football-player-table td:nth-child(2)',
  '.football-player-table tbody tr:nth-child(even)',
]);
const sharedFootballRules = footballRules.filter(selector => !footballLayoutRules.has(selector));

describe('football player stats look like the hockey player stats', () => {
  it('has styles for the football table', () => {
    expect(footballRules.length).toBeGreaterThanOrEqual(9);
  });

  it.each(sharedFootballRules)('rule "%s" matches its hockey counterpart', (selector) => {
    const counterpart = selector.replaceAll('football-player', 'hockey-player');
    expect(hockey.has(counterpart), `no hockey rule "${counterpart}"`).toBe(true);
    expect(football.get(selector)).toEqual(hockey.get(counterpart));
  });

  it('allows wider boxscore tables to scroll horizontally', () => {
    expect(football.get('.football-player-table-wrap')).toMatchObject({
      width: '100%',
      'overflow-x': 'auto',
    });
    expect(football.get('.football-player-table')).toMatchObject({ width: '100%', 'table-layout': 'fixed' });
    expect(football.get('.football-player-table th:nth-child(2), .football-player-table td:nth-child(2)'))
      .toMatchObject({ overflow: 'hidden', 'text-overflow': 'ellipsis' });
  });

  it('uses a theme-aware alternate background for player rows', () => {
    expect(football.get('.football-player-table tbody tr:nth-child(even)'))
      .toEqual({ background: 'var(--tile-bg-secondary)' });
  });

  it('overrides the header and title colour in dark mode like hockey does', () => {
    expect(footballRules.some(selector => /data-theme="dark"\].*football-player-table th/.test(selector))).toBe(true);
    expect(footballRules.some(selector => /data-theme="dark"\].*football-player-stat-title/.test(selector))).toBe(true);
  });

  it('takes every colour from theme tokens, never a fixed light colour', () => {
    for (const selector of footballRules) {
      for (const [property, value] of Object.entries(football.get(selector))) {
        if (/color|background|border/.test(property)) {
          // A fallback inside var(--token, #hex) is fine; a bare fixed colour is not
          const withoutTokens = value.replace(/var\([^)]*\)/g, '');
          expect(withoutTokens, `${selector} { ${property} }`).not.toMatch(/#[0-9a-f]{3,8}\b|\bwhite\b|\bblack\b|rgb/i);
        }
      }
    }
  });

  it('keeps text and background readable in dark mode (the theme tokens differ)', () => {
    const dark = indexCss.match(/\[data-theme="dark"\]\s*\{([^}]*)\}/)?.[1] ?? '';
    const light = indexCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '';
    const token = (block, name) => block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,6})`))?.[1];
    const luminance = (hex) => {
      const full = hex.length === 4 ? `#${[...hex.slice(1)].map(c => c + c).join('')}` : hex;
      const [r, g, b] = [1, 3, 5].map(i => parseInt(full.slice(i, i + 2), 16));
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    };
    // The table text uses --text-strong on the pane background
    expect(luminance(token(dark, '--text-strong'))).toBeGreaterThan(0.7);
    expect(luminance(token(dark, '--bg-color'))).toBeLessThan(0.3);
    expect(luminance(token(light, '--text-strong'))).toBeLessThan(0.3);
    expect(luminance(token(light, '--bg-color'))).toBeGreaterThan(0.9);
  });
});
