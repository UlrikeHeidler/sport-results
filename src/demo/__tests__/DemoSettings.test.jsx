import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import DemoSettings from '../DemoSettings';
import { demoServer } from '../demoServer';

const setUrl = path => window.history.pushState({}, '', path);

describe('DemoSettings popup', () => {
  const adapter = demoServer.getAdapter('nfl');
  const clock = demoServer.getClock('nfl');
  beforeEach(() => {
    setUrl('/sport-results/?demo=true');
    demoServer.setSpeed(30);
    clock.seek(adapter.endMs * 0.3);
    demoServer.pause();
  });

  const speedInput = () => screen.getByLabelText('Custom speed');

  it('sets the speed from a preset', () => {
    render(<DemoSettings onClose={vi.fn()} />);
    fireEvent.click(within(screen.getByRole('group', { name: 'Speed presets' })).getByText('120×'));
    expect(demoServer.getSpeed()).toBe(120);
  });

  it.each([
    ['abc', 30], ['', 30], ['NaN', 30], ['Infinity', 30], ['<script>alert(1)</script>', 30],
    ['1e9', 600], ['-50', 1], ['0', 1], ['99999999999999999999', 600],
  ])('custom speed %j never leaves the allowed range (becomes %s)', (typed, expected) => {
    render(<DemoSettings onClose={vi.fn()} />);
    fireEvent.change(speedInput(), { target: { value: typed } });
    fireEvent.blur(speedInput());
    expect(demoServer.getSpeed()).toBe(expected);
    expect(speedInput()).toHaveValue(String(expected));
  });

  it('commits a custom speed with Enter', () => {
    render(<DemoSettings onClose={vi.fn()} />);
    fireEvent.change(speedInput(), { target: { value: '45' } });
    fireEvent.keyDown(speedInput(), { key: 'Enter' });
    expect(demoServer.getSpeed()).toBe(45);
  });

  it('jumps to a quarter, a drive and a scoring play from the lists', () => {
    render(<DemoSettings onClose={vi.fn()} />);
    const quarter = screen.getByLabelText('Quarter');
    fireEvent.change(quarter, { target: { value: String([...quarter.options].findIndex(o => o.text === 'Final') - 1) } });
    expect(clock.getTime()).toBe(adapter.endMs);

    fireEvent.change(screen.getByLabelText('Drive'), { target: { value: '2' } });
    expect(clock.getTime()).toBeGreaterThan(0);
    expect(clock.getTime()).toBeLessThan(adapter.endMs);

    clock.seek(0);
    fireEvent.change(screen.getByLabelText('Scoring play'), { target: { value: '0' } });
    expect(clock.getTime()).toBeGreaterThan(0);
  });

  it('ignores a jump to an option that does not exist', () => {
    render(<DemoSettings onClose={vi.fn()} />);
    const before = clock.getTime();
    fireEvent.change(screen.getByLabelText('Drive'), { target: { value: '9999' } });
    expect(clock.getTime()).toBe(before);
  });

  it('keeps the position slider inside the game, even for hostile values', () => {
    render(<DemoSettings onClose={vi.fn()} />);
    const slider = screen.getByLabelText('Game position');
    fireEvent.change(slider, { target: { value: '99999999999' } });
    expect(clock.getTime()).toBe(adapter.endMs);
    fireEvent.change(slider, { target: { value: '-99999999999' } });
    expect(clock.getTime()).toBeLessThan(0);
    expect(Number.isFinite(clock.getTime())).toBe(true);
  });

  it('pauses and resumes', () => {
    render(<DemoSettings onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('▶ Play'));
    expect(demoServer.isPaused()).toBe(false);
    fireEvent.click(screen.getByText('⏸ Pause'));
    expect(demoServer.isPaused()).toBe(true);
  });

  it('shows a URL that reproduces the current speed and games, and exits demo mode without it', () => {
    setUrl('/sport-results/?demo=true&speed=5&keep=1');
    demoServer.setSpeed(60);
    const navigate = vi.fn();
    render(<DemoSettings onClose={vi.fn()} navigate={navigate} />);
    const shown = new URL(screen.getByLabelText('Demo URL').value);
    expect(shown.searchParams.get('demo')).toBe('true');
    expect(shown.searchParams.get('speed')).toBe('60');
    expect(shown.searchParams.get('games')).toBe(demoServer.adapters.map(item => item.id).join(','));
    expect(shown.searchParams.get('keep')).toBe('1');

    fireEvent.click(screen.getByText('Exit demo mode'));
    expect(new URL(navigate.mock.calls[0][0]).search).toBe('?keep=1');
  });

  it('closes with Escape and with the close button', () => {
    const onClose = vi.fn();
    render(<DemoSettings onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByLabelText('Close demo settings'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('survives a blocked clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    });
    render(<DemoSettings onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('Copy'));
    await Promise.resolve();
    expect(screen.getByText('Copy')).toBeInTheDocument();
  });
});
