import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyTheme, THEME_COLORS } from '../theme';

describe('applyTheme', () => {
  beforeEach(() => {
    document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#ffffff">');
  });

  afterEach(() => {
    document.querySelector('meta[name="theme-color"]')?.remove();
    document.documentElement.removeAttribute('data-theme');
  });

  it('sets the theme attribute and the matching browser colour', () => {
    applyTheme(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(THEME_COLORS.dark);

    applyTheme(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(THEME_COLORS.light);
  });

  it('still sets the theme when the page has no theme-color tag', () => {
    document.querySelector('meta[name="theme-color"]').remove();
    expect(() => applyTheme(true)).not.toThrow();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it.each([undefined, null, 0, '', 'yes', {}])('treats %j as a plain truthy/falsy flag and only writes known colours', (value) => {
    applyTheme(value);
    const colour = document.querySelector('meta[name="theme-color"]').getAttribute('content');
    expect(Object.values(THEME_COLORS)).toContain(colour);
    expect(['dark', 'light']).toContain(document.documentElement.getAttribute('data-theme'));
  });
});
