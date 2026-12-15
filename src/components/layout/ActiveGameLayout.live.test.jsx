import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ActiveGameLayout from './ActiveGameLayout';

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children }) => <div>{children}</div>,
  Droppable: ({ children }) => children({ droppableProps: {}, innerRef: vi.fn(), placeholder: null })
}));
vi.mock('../game-tiles/GameTileFactory', () => ({ default: () => <div /> }));
vi.mock('../detail/DetailPane', () => ({ default: () => <div /> }));

const live = (id, league, away, home) => ({
  id, league, awayTeam: { abbreviation: away }, homeTeam: { abbreviation: home }
});

const props = (liveGames, count = liveGames?.length ?? 0) => ({
  filteredGames: [],
  settings: { selectedLeagues: ['NHL'], refreshInterval: 30 },
  loading: false,
  error: null,
  updateFrequency: '30s',
  liveGamesCount: count,
  liveGames,
  onForceRefresh: vi.fn(),
  recordsOverlay: {},
  pinnedIds: new Set(),
  activeDetailKeys: [],
  togglePin: vi.fn(),
  isInDetailMode: vi.fn(() => false),
  toggleDetailMode: vi.fn(),
  onRecordsUpdate: vi.fn()
});

describe('live games popup', () => {
  const games = [live('1', 'NHL', 'BOS', 'NYR'), live('2', 'FBS', 'OSU', 'MICH')];

  it('is hidden until tapped, then lists each game', () => {
    render(<ActiveGameLayout {...props(games)} />);
    expect(screen.queryByText('BOS @ NYR')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(screen.getByText('BOS @ NYR')).toBeInTheDocument();
    expect(screen.getByText('OSU @ MICH')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(screen.queryByText('BOS @ NYR')).toBeNull();
  });

  it('groups games under one heading per league, in first-seen order', () => {
    const mixed = [live('1', 'NHL', 'BOS', 'NYR'), live('2', 'FBS', 'OSU', 'MICH'), live('3', 'NHL', 'TOR', 'MTL')];
    const { container } = render(<ActiveGameLayout {...props(mixed)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    const headings = [...container.querySelectorAll('.live-games-league')].map(el => el.textContent);
    expect(headings).toEqual(['🏒 NHL', '🏈 FBS']);
    const nhl = container.querySelector('.live-games-group');
    expect([...nhl.querySelectorAll('li')].map(el => el.textContent)).toEqual(['BOS @ NYR', 'TOR @ MTL']);
  });

  it.each(['__proto__', 'constructor', 'toString'])('falls back to a trophy for prototype key %s', (league) => {
    const { container } = render(<ActiveGameLayout {...props([live('1', league, 'A', 'B')])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(container.querySelector('.live-games-league').textContent).toBe(`🏆 ${league}`);
  });

  it('opens on hover and closes on mouse leave and Escape', () => {
    const { container } = render(<ActiveGameLayout {...props(games)} />);
    const info = container.querySelector('.live-games-info');
    fireEvent.mouseEnter(info);
    expect(screen.getByText('BOS @ NYR')).toBeInTheDocument();
    fireEvent.keyDown(info, { key: 'Escape' });
    expect(screen.queryByText('BOS @ NYR')).toBeNull();
    fireEvent.mouseEnter(info);
    fireEvent.mouseLeave(info);
    expect(screen.queryByText('BOS @ NYR')).toBeNull();
  });

  it('renders hostile strings as text, never as markup', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const { container } = render(<ActiveGameLayout {...props([live('3', evil, evil, evil)])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(container.querySelector('.live-games-popup img')).toBeNull();
    expect(container.querySelector('.live-games-popup').textContent).toContain(evil);
    expect(container.querySelector('.live-games-popup .live-games-league').textContent).toBe(`🏆 ${evil}`);
  });

  it.each([[undefined], [null], ['junk'], [{}]])('tolerates malformed liveGames %j', (value) => {
    render(<ActiveGameLayout {...props(value, 2)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(screen.queryByRole('group', { name: 'Live games' })).toBeNull();
  });

  it('tolerates games with missing team data', () => {
    render(<ActiveGameLayout {...props([{ id: '9', league: 'NHL' }])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(screen.getByRole('group', { name: 'Live games' })).toBeInTheDocument();
  });
});

describe('live games popup: tapping outside', () => {
  const games = [live('1', 'NHL', 'BOS', 'NYR')];

  it('closes when the user taps or clicks anywhere outside it', () => {
    render(<div><span data-testid="outside">elsewhere</span><ActiveGameLayout {...props(games)} /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));
    expect(screen.getByText('BOS @ NYR')).toBeInTheDocument();

    fireEvent.pointerDown(screen.getByTestId('outside'));
    expect(screen.queryByText('BOS @ NYR')).toBeNull();
  });

  it('stays open when the tap lands inside the popup itself', () => {
    render(<ActiveGameLayout {...props(games)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show live games' }));

    fireEvent.pointerDown(screen.getByText('BOS @ NYR'));
    expect(screen.getByText('BOS @ NYR')).toBeInTheDocument();
  });

  it('stops listening once it is closed', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    render(<ActiveGameLayout {...props(games)} />);
    const button = screen.getByRole('button', { name: 'Show live games' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    remove.mockRestore();
  });
});
