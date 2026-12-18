import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import DetailPane from './DetailPane';

vi.mock('../game-tiles/GameTileFactory', () => ({ default: () => null }));
vi.mock('./content/FootballDetailContent', () => ({ default: () => null }));
vi.mock('./content/BaseballDetailContent', () => ({ default: () => null }));
vi.mock('./content/HockeyDetailContent', () => ({ default: () => null }));
vi.mock('./content/BasketballDetailContent', () => ({ default: () => null }));
vi.mock('./content/SoccerDetailContent', () => ({ default: () => null }));
vi.mock('../../hooks/useGameDetail', () => ({
  useGameDetail: vi.fn(game => ({ data: null, displayGame: game, loading: false, error: null })),
}));

afterEach(() => vi.clearAllMocks());

const label = (game) => {
  const { container } = render(
    <DetailPane game={{ id: 'g1', status: { type: 'STATUS_SCHEDULED' }, ...game }} colorCoding onClose={() => {}} />
  );
  return container.querySelector('.detail-pane-label');
};

describe('the league pill and its badges in the detail pane header', () => {
  it('form one connected group in front of the "Detail View" text', () => {
    const header = label({
      league: 'nhl',
      seasonType: { type: 3, slug: 'post-season' },
      series: { summary: 'BOS leads series 2-1' },
    });
    const pills = header.querySelector(':scope > .league-pills');
    expect(pills).not.toBeNull();
    expect(header.firstElementChild).toBe(pills);
    expect([...pills.children].map(child => child.textContent)).toEqual(['NHL', 'PLAYOFFS', 'BOS leads series 2-1']);
    expect(pills.firstElementChild).toHaveClass('detail-pane-league');
    expect(pills.textContent).not.toMatch(/Detail View/);
    expect(header.textContent.endsWith('Detail View')).toBe(true);
  });

  it('include the round of a Little League game', () => {
    const header = label({
      league: 'llws',
      seasonType: { type: 3, slug: 'post-season', headline: 'Little League Baseball World Series - Consolation Game' },
    });
    expect([...header.querySelector('.league-pills').children].map(child => child.textContent))
      .toEqual(['LLWS', 'PLAYOFFS', 'Consolation Game']);
  });

  it('keep the clickable league pill inside the group for leagues with standings', () => {
    const header = label({ league: 'nba' });
    const first = header.querySelector('.league-pills').firstElementChild;
    expect(first.tagName).toBe('BUTTON');
    expect(first).toHaveClass('detail-pane-league');
  });

  it('are an empty group, not a crash, for a game without a league', () => {
    expect(() => label({ league: undefined })).not.toThrow();
    expect(() => label({ league: '<img src=x onerror=alert(1)>' })).not.toThrow();
  });
});

describe('the connected look (index.css)', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
  const detailCss = readFileSync(resolve(process.cwd(), 'src/components/detail/DetailPane.css'), 'utf8');
  const rule = (source, selector) => {
    const escaped = selector.replace(/[.>+*]/g, match => `\\${match}`).replace(/\s+/g, '\\s*');
    const block = source.match(new RegExp(String.raw`(?:^|\n)${escaped}\s*\{([^}]*)\}`));
    expect(block, `${selector} rule not found`).not.toBeNull();
    return block[1];
  };

  it('puts the pills in one row with no space between them', () => {
    const group = rule(css, '.league-pills');
    expect(group).toMatch(/display:\s*inline-flex/);
    expect(group).toMatch(/gap:\s*0\s*;/);
  });

  it('squares the joined edges and rounds only the two outer ends', () => {
    expect(rule(css, '.league-pills > .league-badge,\n.league-pills > .detail-pane-league,\n.league-pills > .season-phase-badge'))
      .toMatch(/border-radius:\s*0\s*;/);
    expect(rule(css, '.league-pills > :first-child')).toMatch(/border-top-left-radius:\s*12px[\s\S]*border-bottom-left-radius:\s*12px/);
    expect(rule(css, '.league-pills > :last-child')).toMatch(/border-top-right-radius:\s*12px[\s\S]*border-bottom-right-radius:\s*12px/);
  });

  it('lets two bordered badges share one border line', () => {
    expect(rule(css, '.league-pills > .season-phase-badge + .season-phase-badge')).toMatch(/margin-left:\s*-1px/);
  });

  it('leaves the space only between the group and the "Detail View" text', () => {
    expect(rule(detailCss, '.detail-pane-label')).toMatch(/gap:\s*0\.4rem/);
  });
});
