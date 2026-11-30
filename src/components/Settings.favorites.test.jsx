import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Settings from './Settings';
import { DEFAULT_SETTINGS } from '../config/constants';

const teams = [
  { id: 'nba5', name: 'Chicago Bulls', abbreviation: 'CHI', league: 'NBA' },
  { id: 'mls183', name: 'Inter Miami', abbreviation: 'MIA', league: 'MLS' },
];

const setup = (settings = DEFAULT_SETTINGS) => {
  const onSettingsChange = vi.fn();
  render(
    <Settings
      settings={settings}
      onSettingsChange={onSettingsChange}
      isOpen
      onClose={() => {}}
      availableTeams={teams}
      onClearStorage={() => {}}
      openLigaDbEnabled={false}
      onOpenLigaDbEnabledChange={() => {}}
    />
  );
  const favorites = screen.getByRole('heading', { name: /Favorite Teams/ }).closest('.setting-group');
  return { onSettingsChange, favorites };
};

describe('Settings favorite teams', () => {
  it('saves a selected team as favorite and remembers its name', () => {
    const { onSettingsChange, favorites } = setup();
    fireEvent.click(within(favorites).getByLabelText('Chicago Bulls (NBA)'));
    expect(within(favorites).getByTitle('Remove Chicago Bulls from favorites')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Save Settings'));
    const saved = onSettingsChange.mock.calls[0][0];
    expect(saved.favoriteTeams).toEqual(['nba5']);
    expect(saved.favoriteTeamNames).toEqual({ nba5: 'Chicago Bulls (NBA)' });
    expect(saved.hiddenTeams).toEqual([]);
  });

  it('unmarks a favorite via its tag', () => {
    const { onSettingsChange, favorites } = setup({
      ...DEFAULT_SETTINGS,
      favoriteTeams: ['nba5'],
      favoriteTeamNames: { nba5: 'Chicago Bulls (NBA)' },
    });
    fireEvent.click(within(favorites).getByTitle('Remove Chicago Bulls from favorites'));
    fireEvent.click(screen.getByText('Save Settings'));
    const saved = onSettingsChange.mock.calls[0][0];
    expect(saved.favoriteTeams).toEqual([]);
    expect(saved.favoriteTeamNames).toEqual({});
  });

  it('labels a favorite that is not in the loaded games from its remembered name', () => {
    const { favorites } = setup({
      ...DEFAULT_SETTINGS,
      favoriteTeams: ['nhl99'],
      favoriteTeamNames: { nhl99: 'Detroit Red Wings (NHL)' },
    });
    expect(within(favorites).getByText('Detroit Red Wings (NHL)')).toBeInTheDocument();
  });

  it('keeps favorites and hidden teams independent', () => {
    const { onSettingsChange, favorites } = setup();
    fireEvent.click(within(favorites).getByLabelText('Inter Miami (MLS)'));
    const hidden = screen.getByRole('heading', { name: /Hidden Teams/ }).closest('.setting-group');
    fireEvent.click(within(hidden).getByLabelText('Chicago Bulls (NBA)'));
    fireEvent.click(screen.getByText('Save Settings'));
    const saved = onSettingsChange.mock.calls[0][0];
    expect(saved.favoriteTeams).toEqual(['mls183']);
    expect(saved.hiddenTeams).toEqual(['nba5']);
  });
});
