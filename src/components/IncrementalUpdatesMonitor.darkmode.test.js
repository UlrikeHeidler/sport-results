import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');
const darkRules = new Map(
  [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .flatMap(([, selectorList, body]) => selectorList.split(',').map(selector => [
      selector.trim(),
      Object.fromEntries(
        body.split(';').map(declaration => declaration.trim()).filter(Boolean).map(declaration => {
          const separator = declaration.indexOf(':');
          return [declaration.slice(0, separator).trim(), declaration.slice(separator + 1).trim()];
        })
      ),
    ]))
);

describe('Incremental Updates Monitor dark mode', () => {
  it.each([
    '.incremental-monitor',
    '.incremental-monitor .monitor-header',
    '.incremental-monitor .monitor-tabs .tab.active',
    '.incremental-monitor .debug-logs',
    '.incremental-monitor .logs-container',
    '.incremental-monitor .debug-info',
    '.incremental-monitor .system-info div',
    '.incremental-monitor .performance-tips',
  ])('defines a dark-mode style for %s', selector => {
    expect(darkRules.has(`[data-theme="dark"] ${selector}`)).toBe(true);
  });

  it('uses dark surfaces and readable text in the debug log and system information', () => {
    expect(darkRules.get('[data-theme="dark"] .incremental-monitor .logs-container'))
      .toMatchObject({ background: '#111827', color: '#e5e7eb' });
    expect(darkRules.get('[data-theme="dark"] .incremental-monitor .log-message'))
      .toMatchObject({ color: '#e5e7eb' });
    expect(darkRules.get('[data-theme="dark"] .incremental-monitor .system-info div'))
      .toMatchObject({ color: '#e5e7eb' });
  });
});
