import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FootballDetailContent from './FootballDetailContent';

const game = {
  league: 'FBS',
  status: { type: 'STATUS_IN_PROGRESS', state: 'in' },
  homeTeam: { id: 'home-id', abbreviation: 'HOM' },
  awayTeam: { id: 'away-id', abbreviation: 'AWY' }
};

const renderDrives = (plays) => {
  const drive = {
    id: 'drive-1',
    team: { id: 'away-id', abbreviation: 'AWY' },
    start: { text: 'AWY 25', period: { number: 1 } },
    plays
  };
  const view = render(
    <FootballDetailContent game={game} data={{ drives: { previous: [drive], current: null } }} />
  );
  clickDrivesTab(view.container);
  fireEvent.click(view.container.querySelector('.drive-header'));
  return view;
};

const playTexts = (container) =>
  [...container.querySelectorAll('.drive-play-text')].map(node => node.textContent);

const clickDrivesTab = container =>
  fireEvent.click([...container.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === 'Drives'));

describe('plays inside an expanded drive', () => {
  it('shows a valid ESPN drive duration next to plays and yards', () => {
    const { container } = render(
      <FootballDetailContent
        game={game}
        data={{ drives: { previous: [{
          id: 'drive-with-duration',
          team: { id: 'away-id', abbreviation: 'AWY' },
          start: { text: 'AWY 25', period: { number: 1 } },
          offensivePlays: 5,
          yards: 42,
          timeElapsed: { displayValue: '2:11' },
          plays: [],
        }], current: null } }}
      />
    );
    clickDrivesTab(container);

    expect(container.querySelector('.drive-stat-num').textContent.trim()).toBe('5 pl · 42 yds · 2:11');
  });

  it.each([undefined, null, { displayValue: 'invalid' }, { displayValue: '2:99' }, { displayValue: 125 }])(
    'omits a missing or malformed drive duration: %j',
    timeElapsed => {
      const { container } = render(
        <FootballDetailContent
          game={game}
          data={{ drives: { previous: [{
            id: 'drive-without-valid-duration',
            team: { id: 'away-id', abbreviation: 'AWY' },
            start: { text: 'AWY 25', period: { number: 1 } },
            offensivePlays: 5,
            yards: 42,
            timeElapsed,
            plays: [],
          }], current: null } }}
        />
      );
      clickDrivesTab(container);

      expect(container.querySelector('.drive-stat-num').textContent.trim()).toBe('5 pl · 42 yds');
    }
  );

  it('lists the newest play first, like the drive list', () => {
    const { container } = renderDrives([
      { id: 'a', text: 'Kickoff return' },
      { id: 'b', text: 'Rush for 3 yards' },
      { id: 'c', text: 'Field goal GOOD' }
    ]);
    expect(playTexts(container)).toEqual(['Field goal GOOD', 'Rush for 3 yards', 'Kickoff return']);
  });

  it('reverses plays that have no id, and does not mutate the incoming data', () => {
    const plays = [{ text: 'first' }, { text: 'second' }, { text: 'third' }];
    const { container, rerender } = renderDrives(plays);
    expect(playTexts(container)).toEqual(['third', 'second', 'first']);
    expect(plays.map(play => play.text)).toEqual(['first', 'second', 'third']);

    // A re-render with the same data must not flip the order back
    rerender(<FootballDetailContent game={game} data={{ drives: { previous: [{
      id: 'drive-1', team: { id: 'away-id', abbreviation: 'AWY' }, start: { text: 'AWY 25', period: { number: 1 } }, plays
    }], current: null } }} />);
    expect(playTexts(container)).toEqual(['third', 'second', 'first']);
  });

  it('renders hostile play text as plain text', () => {
    const { container } = renderDrives([
      { id: 'a', text: '<img src=x onerror=alert(1)>' },
      { id: 'b', text: '"><script>alert(1)</script>' }
    ]);
    expect(playTexts(container)).toEqual(['"><script>alert(1)</script>', '<img src=x onerror=alert(1)>']);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('shows no play list for a drive without plays', () => {
    for (const plays of [[], null, undefined]) {
      const { container, unmount } = renderDrives(plays);
      expect(container.querySelector('.drive-plays-list')).toBeNull();
      unmount();
    }
  });
});
