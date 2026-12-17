import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DemoToggle from '../DemoToggle';

const setUrl = path => window.history.pushState({}, '', path);
afterEach(() => setUrl('/'));

describe('DemoToggle', () => {
  it('switches demo mode on by navigating to the same page with ?demo=true', () => {
    setUrl('/sport-results/?keep=1');
    const navigate = vi.fn();
    render(<DemoToggle navigate={navigate} />);
    const toggle = screen.getByRole('switch', { hidden: true });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    const target = new URL(navigate.mock.calls[0][0]);
    expect(target.origin).toBe(window.location.origin);
    expect(target.pathname).toBe('/sport-results/');
    expect(target.searchParams.get('demo')).toBe('true');
    expect(target.searchParams.get('keep')).toBe('1');
  });

  it('switches demo mode off, dropping demo and speed', () => {
    setUrl('/sport-results/?demo=true&speed=60&keep=1');
    const navigate = vi.fn();
    render(<DemoToggle navigate={navigate} />);
    const toggle = screen.getByRole('switch', { hidden: true });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggle);
    expect(new URL(navigate.mock.calls[0][0]).search).toBe('?keep=1');
  });

  it.each(['?demo=TRUE', '?demo=1', '?demo=%3Cscript%3E', '?demo=true%00'])(
    'does not treat %s as demo mode being on',
    search => {
      setUrl(`/sport-results/${search}`);
      render(<DemoToggle navigate={vi.fn()} />);
      expect(screen.getByRole('switch', { hidden: true })).toHaveAttribute('aria-checked', 'false');
    },
  );

  it('does not let the click reach the header behind it', () => {
    const outer = vi.fn();
    render(<div onClick={outer}><DemoToggle navigate={vi.fn()} /></div>);
    fireEvent.click(screen.getByRole('switch', { hidden: true }));
    expect(outer).not.toHaveBeenCalled();
  });
});

describe('demo.css', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/demo/demo.css'), 'utf8');

  it('hides the header switch by default and shows it only on wide screens', () => {
    expect(css).toMatch(/\.demo-toggle\s*\{[^}]*display:\s*none/);
    const wide = css.match(/@media \(min-width:\s*(\d+)px\)\s*\{\s*\.demo-toggle\s*\{\s*display:\s*inline-flex/);
    expect(wide).not.toBeNull();
    expect(Number(wide[1])).toBeGreaterThanOrEqual(768);
  });
});
