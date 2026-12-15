import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const publicDir = resolve(process.cwd(), 'public');
const read = relative => readFileSync(resolve(publicDir, relative), 'utf8');

const ICONS = ['favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg', 'icons/icon-maskable-512.svg'];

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

describe('web manifest icons', () => {
  const manifest = JSON.parse(read('manifest.json'));

  it('only references icon files that exist', () => {
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    manifest.icons.forEach(icon => {
      expect(icon.src).toMatch(/^icons\/[\w.-]+\.svg$/);
      expect(existsSync(resolve(publicDir, icon.src)), icon.src).toBe(true);
      expect(icon.type).toBe('image/svg+xml');
    });
  });

  it('declares a maskable icon', () => {
    expect(manifest.icons.some(icon => icon.purpose === 'maskable')).toBe(true);
  });
});
