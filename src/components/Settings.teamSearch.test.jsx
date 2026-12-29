import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/teamDirectory', async (importOriginal) => ({
  ...(await importOriginal()),
  loadTeamDirectory: vi.fn(),
}));

import Settings from './Settings';
import { DEFAULT_SETTINGS } from '../config/constants';
import { loadTeamDirectory } from '../services/teamDirectory';

const todayTeams = [
  { id: 'nba5', name: 'Chicago Bulls', abbreviation: 'CHI', league: 'NBA' },
];

const directoryTeams = [
  { id: 'nba5', name: 'Chicago Bulls', abbreviation: 'CHI', league: 'NBA' },
  { id: 'soccer132', name: 'Bayern Munich', abbreviation: 'BAY', league: 'BUNDESLIGA1, DFB_POKAL, UCL' },
  { id: 'ncaam150', name: 'Duke Blue Devils', abbreviation: 'DUKE', league: 'NCAAM' },
  { id: 'ncaaw150', name: 'Duke Blue Devils', abbreviation: 'DUKE', league: 'NCAAW' },
];

const open = (overrides = {}) => {
  const onSettingsChange = vi.fn();
  render(
    <Settings
      settings={{ ...DEFAULT_SETTINGS, ...overrides }}
      onSettingsChange={onSettingsChange}
      isOpen
      onClose={() => {}}
      availableTeams={todayTeams}
      onClearStorage={() => {}}
      openLigaDbEnabled={false}
      onOpenLigaDbEnabledChange={() => {}}
    />
  );
  const section = name => screen.getByRole('heading', { name }).closest('.setting-group');
  return { onSettingsChange, favorites: section(/Favorite Teams/), hidden: section(/Hidden Teams/) };
};

const search = (section, text) =>
  fireEvent.change(within(section).getByRole('textbox'), { target: { value: text } });

beforeEach(() => {
  loadTeamDirectory.mockReset();
  loadTeamDirectory.mockResolvedValue({ teams: directoryTeams, failedLeagues: [] });
});

describe('team search in settings', () => {
  it("shows only today's teams, and requests nothing, until the user searches", () => {
    const { favorites } = open();

    expect(within(favorites).getByLabelText('Chicago Bulls (NBA)')).toBeInTheDocument();
    expect(within(favorites).queryByLabelText(/Bayern/)).toBeNull();
    expect(within(favorites).getByRole('status')).toHaveTextContent("Showing teams in today's games");
    expect(loadTeamDirectory).not.toHaveBeenCalled();
  });

  it('finds teams that are not playing today once the user types', async () => {
    const { favorites } = open();
    search(favorites, 'bayern');

    expect(await within(favorites).findByLabelText('Bayern Munich (BUNDESLIGA1, DFB_POKAL, UCL)')).toBeInTheDocument();
    expect(loadTeamDirectory).toHaveBeenCalledTimes(1);
    expect(within(favorites).queryByLabelText(/Chicago Bulls/)).toBeNull();
  });

  it('resolves a saved hidden-team id as soon as settings open', async () => {
    loadTeamDirectory.mockResolvedValue({
      teams: [
        ...directoryTeams,
        { id: 'cfb194', name: 'Ohio State Buckeyes', abbreviation: 'OSU', league: 'CFB' },
      ],
      failedLeagues: [],
    });

    const { hidden } = open({ hiddenTeams: ['cfb194'] });

    expect(await within(hidden).findByText('Ohio State Buckeyes')).toBeInTheDocument();
    expect(loadTeamDirectory).toHaveBeenCalledTimes(1);
    expect(within(hidden).getByRole('textbox')).toHaveValue('');
  });

  it('asks only once, even when both pickers are used', async () => {
    const { favorites, hidden } = open();
    search(favorites, 'bay');
    await within(favorites).findByLabelText(/Bayern/);
    search(hidden, 'duke');
    await within(hidden).findAllByLabelText(/Duke/);
    expect(loadTeamDirectory).toHaveBeenCalledTimes(1);
  });

  it('saves a searched club as a favorite under its shared key, with a readable name', async () => {
    const { favorites, onSettingsChange } = open();
    search(favorites, 'bayern');
    fireEvent.click(await within(favorites).findByLabelText(/Bayern Munich/));
    fireEvent.click(screen.getByText('Save Settings'));

    const saved = onSettingsChange.mock.calls[0][0];
    expect(saved.favoriteTeams).toEqual(['soccer132']);
    expect(saved.favoriteTeamNames.soccer132).toBe('Bayern Munich (BUNDESLIGA1, DFB_POKAL, UCL)');
  });

  it('hides a searched club in all competitions with one selection', async () => {
    const { hidden, onSettingsChange } = open();
    search(hidden, 'bayern');
    fireEvent.click(await within(hidden).findByLabelText(/Bayern Munich/));
    fireEvent.click(screen.getByText('Save Settings'));
    expect(onSettingsChange.mock.calls[0][0].hiddenTeams).toEqual(['soccer132']);
  });

  it("lists men's and women's college teams separately", async () => {
    const { favorites } = open();
    search(favorites, 'duke');
    expect(await within(favorites).findByLabelText('Duke Blue Devils (NCAAM)')).toBeInTheDocument();
    expect(within(favorites).getByLabelText('Duke Blue Devils (NCAAW)')).toBeInTheDocument();
  });

  it('shows a loading message, then the results', async () => {
    let finish;
    loadTeamDirectory.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const { favorites } = open();
    search(favorites, 'bayern');

    expect(await within(favorites).findByText('Loading all teams…')).toBeInTheDocument();
    await act(async () => finish({ teams: directoryTeams, failedLeagues: [] }));
    expect(await within(favorites).findByLabelText(/Bayern Munich/)).toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    const { favorites } = open();
    search(favorites, 'zzzzzz');
    await waitFor(() => expect(within(favorites).getByRole('status')).toHaveTextContent('No teams found.'));
  });

  it('reports leagues that failed to load, keeps the rest searchable, and can try again', async () => {
    loadTeamDirectory.mockResolvedValueOnce({ teams: directoryTeams, failedLeagues: ['mls', 'ucl'] });
    const { favorites } = open();
    search(favorites, 'bayern');

    expect(await within(favorites).findByText(/Could not load the team list for MLS, UCL/)).toBeInTheDocument();
    expect(within(favorites).getByLabelText(/Bayern Munich/)).toBeInTheDocument();

    loadTeamDirectory.mockResolvedValueOnce({ teams: directoryTeams, failedLeagues: [] });
    fireEvent.click(within(favorites).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(loadTeamDirectory).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(favorites).queryByText(/Could not load/)).toBeNull());
  });

  it('copes with the whole directory request failing', async () => {
    loadTeamDirectory.mockRejectedValue(new Error('network down'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { favorites } = open();
    search(favorites, 'chicago');

    expect(await within(favorites).findByText(/Could not load the team list/)).toBeInTheDocument();
    expect(within(favorites).getByLabelText('Chicago Bulls (NBA)')).toBeInTheDocument(); // today's teams still work
  });

  it('caps a very long result list and says how many there are', async () => {
    const many = Array.from({ length: 450 }, (_, index) => (
      { id: `ncaam${index}`, name: `State College ${index}`, abbreviation: `SC${index}`, league: 'NCAAM' }
    ));
    loadTeamDirectory.mockResolvedValue({ teams: many, failedLeagues: [] });
    const { favorites } = open();
    search(favorites, 'state');

    await within(favorites).findAllByRole('checkbox');
    expect(within(favorites).getAllByRole('checkbox')).toHaveLength(100);
    expect(within(favorites).getByRole('status')).toHaveTextContent('Showing 100 of 450 teams');
  });

  it.each(['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', '(((', '[a-z]+', '.*', ['java', 'script:alert(1)'].join(''), 'ü'.repeat(500)])(
    'treats the hostile search %j as plain text', async (text) => {
      const { favorites } = open();
      search(favorites, text);

      await waitFor(() => expect(within(favorites).getByRole('status')).toHaveTextContent('No teams found.'));
      expect(favorites.querySelector('img, script')).toBeNull();
      expect(within(favorites).getByRole('textbox').value.length).toBeLessThanOrEqual(80);
    });

  it('renders hostile team names from the network as text, never as markup', async () => {
    loadTeamDirectory.mockResolvedValue({
      teams: [{ id: 'soccer1', name: '<img src=x onerror=alert(1)>', abbreviation: 'X', league: 'UCL' }],
      failedLeagues: [],
    });
    const { favorites } = open();
    search(favorites, 'img');

    expect(await within(favorites).findByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(favorites.querySelector('.hidden-teams-list img')).toBeNull();
  });

  it('does not search while the dialog is closed', () => {
    render(
      <Settings
        settings={DEFAULT_SETTINGS}
        onSettingsChange={vi.fn()}
        isOpen={false}
        onClose={() => {}}
        availableTeams={todayTeams}
        onClearStorage={() => {}}
        openLigaDbEnabled={false}
        onOpenLigaDbEnabledChange={() => {}}
      />
    );
    expect(loadTeamDirectory).not.toHaveBeenCalled();
  });
});
