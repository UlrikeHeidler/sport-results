import { describe, it, expect } from 'vitest';
import { safeImageUrl } from './safeUrl';

describe('safeImageUrl', () => {
  it('keeps https URLs', () => {
    expect(safeImageUrl('https://a.espncdn.com/i/teamlogos/nfl/500/ne.png'))
      .toBe('https://a.espncdn.com/i/teamlogos/nfl/500/ne.png');
  });

  it.each([
    'http://example.com/logo.png',
    // eslint-disable-next-line no-script-url
    'javascript:alert(1)',
    'data:image/svg+xml;base64,AAAA',
    '//example.com/logo.png',
    '/relative/logo.png',
    'not a url',
    '',
    null,
    undefined,
    42,
    {},
  ])('rejects %p', (value) => {
    expect(safeImageUrl(value)).toBe('');
  });
});
