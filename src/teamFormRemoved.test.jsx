import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Settings from './components/Settings';
import { TeamName } from './components/shared/TeamInfo';
import { DEFAULT_SETTINGS } from './config/constants';
import { sanitizeSettings } from './utils/storage';

describe('team form indicators are gone', () => {
  it('has no option for them in the settings dialog or the defaults', () => {
    render(
      <Settings
        settings={DEFAULT_SETTINGS}
        onSettingsChange={vi.fn()}
        isOpen
        onClose={() => {}}
        availableTeams={[]}
        onClearStorage={() => {}}
        openLigaDbEnabled={false}
        onOpenLigaDbEnabledChange={() => {}}
      />
    );

    expect(screen.queryByText(/team form/i)).toBeNull();
    expect(DEFAULT_SETTINGS).not.toHaveProperty('showTeamForm');
  });

  it('drops a leftover saved value instead of carrying it into the app state', () => {
    const saved = { colorCoding: false, showTeamForm: true, refreshInterval: 30 };
    const clean = sanitizeSettings(saved);

    expect(clean).toEqual({ colorCoding: false, refreshInterval: 30 });
    expect(clean).not.toHaveProperty('showTeamForm');
  });

  it('still drops a hostile leftover value', () => {
    const hostile = JSON.parse('{"showTeamForm": "<img src=x onerror=alert(1)>", "__proto__": {"showTeamForm": true}}');
    const clean = sanitizeSettings(hostile);

    expect(clean).not.toHaveProperty('showTeamForm');
    expect(({}).showTeamForm).toBeUndefined();
  });

  it('renders the team name without any form markers', () => {
    const { container } = render(
      <TeamName
        team={{ id: 't1', name: 'Home', abbreviation: 'HOM' }}
        game={{ league: 'nfl' }}
        isHome
        showForm
      />
    );

    expect(container.querySelector('.team-form, .form-indicator')).toBeNull();
    expect(screen.getByText('HOM')).toBeInTheDocument();
  });
});
