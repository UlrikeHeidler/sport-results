import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Settings from './Settings';
import { DEFAULT_SETTINGS } from '../config/constants';

const setup = (settings) => {
  const onSettingsChange = vi.fn();
  render(
    <Settings
      settings={settings}
      onSettingsChange={onSettingsChange}
      isOpen
      onClose={() => {}}
      availableTeams={[]}
      onClearStorage={() => {}}
      openLigaDbEnabled={false}
      onOpenLigaDbEnabledChange={() => {}}
    />
  );
  return { onSettingsChange };
};

describe('Settings yesterday toggle', () => {
  it('is always rendered and reflects the stored value', () => {
    setup({ ...DEFAULT_SETTINGS, showYesterdayResults: false });
    expect(screen.getByLabelText("Show yesterday's results")).not.toBeChecked();
  });

  it('turns yesterday results off and saves it', () => {
    const { onSettingsChange } = setup({ ...DEFAULT_SETTINGS, showYesterdayResults: true });
    fireEvent.click(screen.getByLabelText("Show yesterday's results"));
    fireEvent.click(screen.getByText('Save Settings'));
    expect(onSettingsChange.mock.calls[0][0].showYesterdayResults).toBe(false);
  });

  it('turns it back on when the stored value is false', () => {
    const { onSettingsChange } = setup({ ...DEFAULT_SETTINGS, showYesterdayResults: false });
    fireEvent.click(screen.getByLabelText("Show yesterday's results"));
    fireEvent.click(screen.getByText('Save Settings'));
    expect(onSettingsChange.mock.calls[0][0].showYesterdayResults).toBe(true);
  });

  it('fails open to checked when the value is missing (hostile/corrupt settings)', () => {
    const { showYesterdayResults, ...rest } = DEFAULT_SETTINGS;
    setup(rest);
    expect(screen.getByLabelText("Show yesterday's results")).toBeChecked();
  });
});
