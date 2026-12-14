import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BaseGameTile from './BaseGameTile';

vi.mock('../../services/espnStandings', () => ({ fetchEspnStandings: vi.fn().mockResolvedValue([]) }));

const css = file => readFileSync(new URL(file, import.meta.url), 'utf8');

const game = league => ({
  id: 'g1',
  league,
  date: '2026-12-02T01:00:00Z',
  status: { type: 'STATUS_IN_PROGRESS', completed: false },
  awayTeam: { id: '1', name: 'Away', abbreviation: 'AWY', score: 0, logo: '/a.png' },
  homeTeam: { id: '2', name: 'Home', abbreviation: 'HOM', score: 0, logo: '/h.png' },
});

const tileOf = (league, colorCoding = true) =>
  render(<BaseGameTile game={game(league)} colorCoding={colorCoding} showTeamForm={false} />)
    .container.querySelector('.game-tile');

describe('game tile surface (inline style vs. stylesheet)', () => {
  it('passes the league palette only as CSS custom properties, never as painted properties', () => {
    const tile = tileOf('NFL');
    expect(tile).toHaveClass('color-coded');
    expect(tile.style.getPropertyValue('--league-primary')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(tile.style.getPropertyValue('--league-bg')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(tile.style.backgroundColor).toBe('');
    expect(tile.style.borderLeft).toBe('');
  });

  it('has no inline style and no color-coded class when colour coding is off', () => {
    const tile = tileOf('NFL', false);
    expect(tile).not.toHaveClass('color-coded');
    expect(tile.getAttribute('style')).toBeNull();
  });

  it.each([
    '__proto__',
    'constructor',
    '"><script>alert(1)</script>',
    'nfl; background:url(//evil.example/x)',
    'x'.repeat(10000),
  ])('never reflects a hostile league string into the style attribute: %s', league => {
    const tile = tileOf(league);
    const style = tile.getAttribute('style') ?? '';
    expect(style).not.toContain('evil.example');
    expect(style).not.toContain('<script');
    expect(style.length).toBeLessThan(200);
    expect(tile.style.getPropertyValue('--league-primary')).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

describe('league lookups with hostile input', () => {
  it('getLeagueInfo/getLeagueColors never throw or hit the prototype for any input', async () => {
    const { getLeagueInfo, getLeagueColors, LEAGUE_INFO, LEAGUE_COLORS } = await import('../../config/constants');
    for (const league of [undefined, null, 42, {}, ['nfl'], { toLowerCase: () => 'nba' }, '__proto__', 'constructor']) {
      expect(getLeagueInfo(league)).toBe(LEAGUE_INFO.nfl);
      expect(getLeagueColors(league)).toBe(LEAGUE_COLORS.nfl);
    }
  });

  it('still resolves real leagues case-insensitively', async () => {
    const { getLeagueInfo, getLeagueColors, LEAGUE_INFO, LEAGUE_COLORS } = await import('../../config/constants');
    expect(getLeagueInfo('NHL')).toBe(LEAGUE_INFO.nhl);
    expect(getLeagueColors('Mls')).toBe(LEAGUE_COLORS.mls);
  });
});

describe('game tile stylesheets', () => {
  const indexCss = css('../../index.css');

  it('keeps the league badge text-only, with no icon and no inline-style matching', () => {
    expect(indexCss).not.toMatch(/\.league-badge::before/);
    expect(indexCss).not.toMatch(/\.game-tile\[style\*=/);
  });

  const tiles = css('./GameTiles.css');
  const football = css('./GameTiles.football.css');

  it('does not use !important to fight an inline background', () => {
    for (const source of [tiles, football]) {
      expect(source).not.toMatch(/\.game-tile[^{]*\{[^}]*background[^;]*!important/);
    }
  });

  it('makes tiles transparent with a full border in dark mode, for every status', () => {
    for (const selector of ['.game-tile', '.game-tile.color-coded', '.game-tile.scheduled', '.game-tile.final']) {
      expect(tiles).toContain(`[data-theme="dark"] ${selector}`);
    }
    const block = tiles.match(/\[data-theme="dark"\] \.game-tile,[^{]*\{([^}]*)\}/)?.[1] ?? '';
    expect(block).toMatch(/background-color:\s*transparent/);
    expect(block).toMatch(/border:\s*1px solid/);
  });
});
