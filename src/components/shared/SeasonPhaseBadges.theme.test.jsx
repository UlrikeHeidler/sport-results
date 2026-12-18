import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import SeasonPhaseBadges from './SeasonPhaseBadges';
import BaseGameTile from '../game-tiles/BaseGameTile';
import { LEAGUE_COLORS } from '../../config/constants';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const block = (selector) => {
  const escaped = selector.replace(/[.[\]"=-]/g, match => `\\${match}`).replace(/\s+/g, '\\s+');
  const found = css.match(new RegExp(String.raw`(?:^|\n)${escaped}\s*\{([^}]*)\}`));
  expect(found, `${selector} rule not found`).not.toBeNull();
  return found[1];
};

// The same maths the browser does for `color-mix(in srgb, X 50%, white)`, and the WCAG contrast ratio.
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
const linear = channel => { const value = channel / 255; return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const contrast = (a, b) => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
};
const DARK_TILE = [30, 30, 30]; // --card-bg in dark mode
const lightened = hex => rgb(hex).map(channel => channel * 0.5 + 255 * 0.5);
const tintedTile = hex => DARK_TILE.map((channel, index) => channel * 0.87 + rgb(hex)[index] * 0.13); // 13% of the league colour

describe('badge colours come from one CSS variable', () => {
  it('passes only the league colour inline, so the stylesheet decides the rest', () => {
    const { container } = render(
      <SeasonPhaseBadges
        game={{ league: 'llws', seasonType: { type: 3, slug: 'post-season', headline: 'X - Championship' }, series: { summary: 'A leads 2-1' } }}
        color="#002D72"
      />
    );
    const badges = [...container.querySelectorAll('.season-phase-badge')];
    expect(badges).toHaveLength(3);
    for (const badge of badges) {
      expect(badge.style.getPropertyValue('--badge-color')).toBe('#002D72');
      // An inline colour would beat the dark-mode rule and bring back the unreadable text.
      expect(badge.style.color).toBe('');
      expect(badge.style.borderColor).toBe('');
      expect(badge.style.background).toBe('');
    }
  });

  it('does the same for the "not needed" badge of a game that will not be played', () => {
    const game = {
      id: 'n1', league: 'nba', date: '2026-04-20T20:00:00Z',
      status: { type: 'STATUS_SCHEDULED', state: 'pre', completed: false },
      series: { completed: true, summary: 'BOS wins series 4-0' },
      awayTeam: { id: '1', name: 'Away', abbreviation: 'AWY', score: 0, logo: '' },
      homeTeam: { id: '2', name: 'Home', abbreviation: 'HOM', score: 0, logo: '' },
    };
    const { container } = render(<BaseGameTile game={game} />);
    const notNeeded = [...container.querySelectorAll('.season-phase-badge')].find(badge => badge.textContent === 'NOT NEEDED');
    expect(notNeeded.style.getPropertyValue('--badge-color')).toBe(LEAGUE_COLORS.nba.primary);
    expect(notNeeded.style.color).toBe('');
  });
});

describe('badge colours in the stylesheet (index.css)', () => {
  it('derives border, tint and text from the variable in light mode', () => {
    const rule = block('.season-phase-badge');
    expect(rule).toMatch(/border:\s*1px solid var\(--badge-color/);
    expect(rule).toMatch(/background:\s*color-mix\(in srgb, var\(--badge-color[^)]*\) 13%, transparent\)/);
    expect(rule).toMatch(/color:\s*var\(--badge-color/);
  });

  it('uses white text and a lighter variant of the league colour as the outline in dark mode', () => {
    const rule = block('[data-theme="dark"] .season-phase-badge');
    expect(rule).toMatch(/(?:^|[\s;])color:\s*#fff\s*;/);
    expect(rule).toMatch(/border-color:\s*color-mix\(in srgb, var\(--badge-color[^)]*\) 50%, white\)/);
    // The text colour is not derived from the league colour any more, so no sport can be too dark to read.
    expect(rule).not.toMatch(/(?:^|[\s;])color:\s*color-mix/);
  });
});

describe('badge readability on the dark tile', () => {
  const colours = [...new Set(Object.values(LEAGUE_COLORS).map(palette => palette.primary))];

  it('covers every league colour in use', () => {
    expect(colours.length).toBeGreaterThanOrEqual(5);
  });

  it.each(colours)('keeps the white text on the %s tint at 4.5 : 1 or better', (hex) => {
    expect(contrast([255, 255, 255], tintedTile(hex))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(colours)('keeps the lightened outline of %s at 3 : 1 or better against the dark tile', (hex) => {
    expect(contrast(lightened(hex), DARK_TILE)).toBeGreaterThanOrEqual(3);
  });

  it('would not show the outline without the lightening (why the rule exists)', () => {
    const invisible = colours.filter(hex => contrast(rgb(hex), DARK_TILE) < 3);
    expect(invisible.length).toBeGreaterThan(0);
  });
});
