// Applies the light/dark theme to the page and keeps the browser UI colour (address bar, installed
// app title bar) in step with the header colour.
export const THEME_COLORS = { light: '#5560d0', dark: '#171a26' };

export const applyTheme = (isDark) => {
  if (typeof document === 'undefined') return;
  const theme = isDark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
};
