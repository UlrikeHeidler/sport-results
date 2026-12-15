import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const settingsCss = readFileSync(resolve(process.cwd(), 'src/components/Settings.css'), 'utf8');
const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');
const settings = readFileSync(resolve(process.cwd(), 'src/components/Settings.jsx'), 'utf8');

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Body of the first top-level rule with exactly this selector.
const rule = (source, selector) =>
  source.match(new RegExp(`(?:^|\\n)${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

describe('header style', () => {
  it('is a flat surface in both themes (no gradient)', () => {
    [rule(css, '.header'), rule(css, '[data-theme="dark"] .header')].forEach(body => {
      expect(body).toMatch(/background:\s*#[0-9a-f]{6};/i);
      expect(body).not.toMatch(/background:[^;]*gradient/);
    });
  });

  it('uses svg icons, not emoji, for its buttons', () => {
    const header = app.slice(app.indexOf('<header'), app.indexOf('</header>'));
    expect(header).not.toMatch(/[➖➕↺⚙📊ℹ⏱]|🔄/u);
  });

  it('every icon-only button has an accessible name', () => {
    const header = app.slice(app.indexOf('<header'), app.indexOf('</header>'));
    const buttons = header.match(/<button(?:=>|[^>])*>/g) ?? [];
    const iconOnly = buttons.filter(button =>
      /className="(zoom-btn|zoom-reset|min-zoom-btn|min-info-btn|header-close-button|update-mode-button|monitor-button|info-button|settings-button)"/.test(button)
    );
    expect(iconOnly.length).toBeGreaterThanOrEqual(10);
    iconOnly.forEach(button => expect(button).toMatch(/aria-label=/));
  });
});

describe('settings dialog style', () => {
  it('keeps title and footer fixed, scrolling only the content', () => {
    expect(rule(css, '.settings-modal')).toMatch(/flex-direction:\s*column/);
    expect(rule(css, '.settings-modal')).toMatch(/overflow:\s*hidden/);
    expect(rule(css, '.settings-content')).toMatch(/overflow-y:\s*auto/);
  });

  it('uses switches for the option rows, keeping a real checkbox underneath', () => {
    expect(settingsCss).toMatch(/\.display-option input\[type="checkbox"\]\s*\{[^}]*appearance:\s*none/);
    expect((settings.match(/type="checkbox"/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it('has no emoji section headings', () => {
    const headings = settings.match(/<h[23]>[^<]*<\/h[23]>/g) ?? [];
    expect(headings.length).toBeGreaterThanOrEqual(5);
    headings.forEach(heading => expect(heading).not.toMatch(/\p{Extended_Pictographic}/u));
  });

  it('fills only the Save button; Reset and Clear are ghost buttons', () => {
    expect(rule(css, '.save-button')).toMatch(/background:\s*#667eea/);
    expect(css).toMatch(/\.reset-button,\s*\.clear-storage-button\s*\{[^}]*background:\s*transparent/);
  });
});
