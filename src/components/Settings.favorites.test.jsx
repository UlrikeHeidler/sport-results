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
  it('saves the favorite-team-only display preference', () => {
    const { onSettingsChange } = setup();
    fireEvent.click(screen.getByLabelText('Show only games with favorite teams'));
    fireEvent.click(screen.getByText('Save Settings'));

    expect(onSettingsChange.mock.calls[0][0].showFavoriteTeamsOnly).toBe(true);
  });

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

describe('Settings teams that play in several competitions', () => {
  const mergedTeams = [
    { id: 'soccer132', name: 'Bayern Munich', abbreviation: 'BAY', league: 'BUNDESLIGA1, DFB_POKAL, UCL' },
    { id: 'ncaam150', name: 'Duke Blue Devils', abbreviation: 'DUKE', league: 'NCAAM' },
    { id: 'ncaaw150', name: 'Duke Blue Devils', abbreviation: 'DUKE', league: 'NCAAW' },
  ];

  const open = (settings, onSettingsChange = vi.fn()) => {
    render(
      <Settings
        settings={{ ...DEFAULT_SETTINGS, ...settings }}
        onSettingsChange={onSettingsChange}
        isOpen
        onClose={() => {}}
        availableTeams={mergedTeams}
        onClearStorage={() => {}}
        openLigaDbEnabled={false}
        onOpenLigaDbEnabledChange={() => {}}
      />
    );
    return onSettingsChange;
  };

  it('lists a club once and names every competition it plays in', () => {
    open({});
    const favorites = screen.getByRole('heading', { name: /Favorite Teams/ }).closest('.setting-group');
    expect(within(favorites).getAllByLabelText('Bayern Munich (BUNDESLIGA1, DFB_POKAL, UCL)')).toHaveLength(1);
  });

  it('shows a favorite saved by an older version (ucl132) as selected', () => {
    open({ favoriteTeams: ['ucl132'], favoriteTeamNames: { ucl132: 'Bayern Munich (UCL)' } });
    const favorites = screen.getByRole('heading', { name: /Favorite Teams/ }).closest('.setting-group');
    expect(within(favorites).getByLabelText('Bayern Munich (BUNDESLIGA1, DFB_POKAL, UCL)')).toBeChecked();
  });

  it('removes an old-style favorite when it is unticked, instead of keeping both keys', () => {
    const onSettingsChange = open({ favoriteTeams: ['ucl132'] });
    const favorites = screen.getByRole('heading', { name: /Favorite Teams/ }).closest('.setting-group');
    fireEvent.click(within(favorites).getByLabelText('Bayern Munich (BUNDESLIGA1, DFB_POKAL, UCL)'));
    fireEvent.click(screen.getByText('Save Settings'));
    expect(onSettingsChange.mock.calls[0][0].favoriteTeams).toEqual([]);
  });

  it('hides a club in all competitions with a single selection', () => {
    const onSettingsChange = open({});
    const hidden = screen.getByRole('heading', { name: /Hidden Teams/ }).closest('.setting-group');
    fireEvent.click(within(hidden).getByLabelText('Bayern Munich (BUNDESLIGA1, DFB_POKAL, UCL)'));
    fireEvent.click(screen.getByText('Save Settings'));
    expect(onSettingsChange.mock.calls[0][0].hiddenTeams).toEqual(['soccer132']);
  });

  it("keeps men's and women's teams selectable independently", () => {
    const onSettingsChange = open({});
    const favorites = screen.getByRole('heading', { name: /Favorite Teams/ }).closest('.setting-group');
    fireEvent.click(within(favorites).getByLabelText('Duke Blue Devils (NCAAW)'));
    expect(within(favorites).getByLabelText('Duke Blue Devils (NCAAW)')).toBeChecked();
    expect(within(favorites).getByLabelText('Duke Blue Devils (NCAAM)')).not.toBeChecked();
    fireEvent.click(screen.getByText('Save Settings'));
    expect(onSettingsChange.mock.calls[0][0].favoriteTeams).toEqual(['ncaaw150']);
  });
});
