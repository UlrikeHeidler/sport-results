import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const publicDir = resolve(process.cwd(), 'public');
const read = relative => readFileSync(resolve(publicDir, relative), 'utf8');
const readBinary = relative => readFileSync(resolve(publicDir, relative));

const ICONS = ['favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg', 'icons/icon-maskable-512.svg'];
const PNG_SIGNATURE = '89504e470d0a1a0a';

describe('app icons', () => {
  it.each(ICONS)('%s is a self-contained, script-free svg', file => {
    const svg = read(file);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/viewBox="0 0 512 512"/);
    // No platform-dependent text/emoji, no active content, no external references.
    expect(svg).not.toMatch(/<text|<script|<foreignObject|<image|\son\w+=|javascript:|xlink:href|href="https?:/i);
    expect(svg).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('all icons share one palette, so they stay consistent', () => {
    const palette = file => [...read(file).matchAll(/stop-color="(#[0-9a-f]{6})"/gi)].map(match => match[1]).sort();
    const reference = palette('favicon.svg');
    expect(reference.length).toBeGreaterThanOrEqual(5);
    ICONS.forEach(file => expect(palette(file)).toEqual(reference));
  });

  it('the maskable icon is full-bleed with the artwork pulled into the safe zone', () => {
    const svg = read('icons/icon-maskable-512.svg');
    expect(svg).toMatch(/<rect width="512" height="512" rx="0"\/>/);
    const scale = Number(svg.match(/scale\(([\d.]+)\)/)?.[1]);
    expect(scale).toBeGreaterThan(0.5);
    expect(scale).toBeLessThanOrEqual(0.8);
  });
});

describe('png icons', () => {
  it.each([
    ['icons/icon-192.png', 192],
    ['icons/icon-512.png', 512],
    ['icons/apple-touch-icon.png', 180],
  ])('%s is a real %i px png', (file, size) => {
    const bytes = readBinary(file);
    expect(bytes.subarray(0, 8).toString('hex')).toBe(PNG_SIGNATURE);
    expect(bytes.readUInt32BE(16)).toBe(size); // IHDR width
    expect(bytes.readUInt32BE(20)).toBe(size); // IHDR height
  });
});

describe('web manifest and page metadata', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

  it('only references icon files that exist, with a matching type', () => {
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
    manifest.icons.forEach(icon => {
      expect(icon.src).toMatch(/^icons\/[\w.-]+\.(svg|png)$/);
      expect(existsSync(resolve(publicDir, icon.src)), icon.src).toBe(true);
      expect(icon.type).toBe(icon.src.endsWith('.png') ? 'image/png' : 'image/svg+xml');
    });
  });

  it('offers png icons (needed for installability on some platforms) and a maskable icon', () => {
    expect(manifest.icons.some(icon => icon.type === 'image/png' && icon.sizes === '192x192')).toBe(true);
    expect(manifest.icons.some(icon => icon.type === 'image/png' && icon.sizes === '512x512')).toBe(true);
    expect(manifest.icons.some(icon => icon.purpose === 'maskable')).toBe(true);
  });

  it('uses the app colours instead of white for the browser and splash screen', () => {
    expect(manifest.theme_color).toBe('#5560d0');
    expect(manifest.background_color).toBe('#171a33');
    expect(html).toMatch(/<meta name="theme-color" content="#5560d0">/);
  });

  it('points iOS at a png touch icon (iOS ignores svg) that exists', () => {
    const href = html.match(/<link rel="apple-touch-icon" href="([^"]+)"/)?.[1];
    expect(href).toBe('icons/apple-touch-icon.png');
    expect(existsSync(resolve(publicDir, href))).toBe(true);
  });

  it('pre-caches every icon the manifest and page reference', () => {
    const sw = read('sw.js');
    manifest.icons
      .filter(icon => icon.purpose !== 'maskable')
      .forEach(icon => expect(sw, icon.src).toContain(`./${icon.src}`));
    expect(sw).toContain('./icons/apple-touch-icon.png');
  });
});
