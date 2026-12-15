import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DateNavigation from './DateNavigation';

describe('DateNavigation', () => {
  it('navigates dates and can return to today', () => {
    const onSelectedDateChange = vi.fn();
    render(
      <DateNavigation
        selectedDate="2026-11-29"
        todayDate="2026-11-30"
        onSelectedDateChange={onSelectedDateChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(onSelectedDateChange).toHaveBeenLastCalledWith('2026-11-28');

    fireEvent.change(screen.getByLabelText('Select game date'), {
      target: { value: '2026-12-01' }
    });
    expect(onSelectedDateChange).toHaveBeenLastCalledWith('2026-12-01');

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(onSelectedDateChange).toHaveBeenLastCalledWith('2026-11-30');

    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(onSelectedDateChange).toHaveBeenLastCalledWith('2026-11-30');
  });

  it('ignores an empty date-picker value', () => {
    const onSelectedDateChange = vi.fn();
    render(
      <DateNavigation
        selectedDate="2026-11-29"
        todayDate="2026-11-29"
        onSelectedDateChange={onSelectedDateChange}
      />
    );

    fireEvent.change(screen.getByLabelText('Select game date'), {
      target: { value: '' }
    });
    expect(onSelectedDateChange).not.toHaveBeenCalled();
  });
});

describe('DateNavigation icons and grouping', () => {
  it('uses svg chevrons, not text glyphs, and keeps accessible names', () => {
    const { container } = render(
      <DateNavigation selectedDate="2026-11-29" todayDate="2026-11-29" onSelectedDateChange={vi.fn()} />
    );
    const prev = screen.getByRole('button', { name: 'Previous day' });
    const next = screen.getByRole('button', { name: 'Next day' });
    expect(prev.querySelector('svg')).not.toBeNull();
    expect(next.querySelector('svg')).not.toBeNull();
    expect(prev.textContent).toBe('');
    expect(next.textContent).toBe('');
    expect(container.querySelectorAll('nav.date-navigation')).toHaveLength(1);
  });

  it('disables Today when already on today', () => {
    render(<DateNavigation selectedDate="2026-11-29" todayDate="2026-11-29" onSelectedDateChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();
  });

  it('does not navigate from a hostile date value', () => {
    const change = vi.fn();
    render(<DateNavigation selectedDate="2026-11-29" todayDate="2026-11-30" onSelectedDateChange={change} />);
    fireEvent.change(screen.getByLabelText('Select game date'), { target: { value: '<img src=x onerror=alert(1)>' } });
    expect(change).not.toHaveBeenCalledWith('<img src=x onerror=alert(1)>');
  });
});
