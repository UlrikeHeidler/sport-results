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
