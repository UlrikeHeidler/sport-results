import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import * as Icons from './Icons';

describe('Icons', () => {
  it.each(Object.entries(Icons))('%s is a decorative, theme-coloured svg', (_name, Icon) => {
    const { container } = render(<Icon />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.querySelector('script, foreignObject')).toBeNull();
  });

  it('applies a custom size and ignores nothing hostile (size is only an attribute)', () => {
    const { container } = render(<Icons.CloseIcon size={'20" onload="alert(1)'} />);
    const svg = container.querySelector('svg');
    expect(svg.hasAttribute('onload')).toBe(false);
    expect(svg.getAttribute('width')).toBe('20" onload="alert(1)');
  });
});
