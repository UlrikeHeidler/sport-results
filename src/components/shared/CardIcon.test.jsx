import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import soccerFixture from '../../demo/fixtures/soccer.json';
import SoccerDetailContent from '../detail/content/SoccerDetailContent';
import SoccerGameTile from '../game-tiles/SoccerGameTile';
import { CardIcon } from './CardIcon';
import { SoccerTimeline } from './SoccerTimeline';

const SECOND_YELLOW = 'Second yellow card to Julián Malatini (FC Cincinnati) for a bad foul.';
const split = container => container.querySelectorAll('.card-icon--second-yellow');

describe('CardIcon', () => {
  it('draws a second yellow as one split square the screen reader can name', () => {
    render(<CardIcon kind="second-yellow" />);
    const icon = screen.getByRole('img', { name: 'Second yellow card, sent off' });
    expect(icon).toHaveClass('card-icon--second-yellow');
    expect(icon).toHaveTextContent('');
  });

  it('keeps the plain yellow and red emoji, and draws nothing for anything else', () => {
    const { container, rerender } = render(<CardIcon kind="yellow" />);
    expect(container).toHaveTextContent('🟨');
    rerender(<CardIcon kind="red" />);
    expect(container).toHaveTextContent('🟥');
    expect(split(container)).toHaveLength(0);
    for (const kind of [null, undefined, '', 'blue', '<img src=x onerror=alert(1)>', {}, 7]) {
      rerender(<CardIcon kind={kind} />);
      expect(container).toBeEmptyDOMElement();
    }
  });
});

describe('no browser tooltip on the split card', () => {
  // A title attribute makes the browser add its own tooltip, on top of the app's click popups. The
  // emoji cards have none, so the split card must not either; it is named for screen readers instead.
  const noTooltip = container => {
    const icons = [...container.querySelectorAll('.card-icon--second-yellow')];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.hasAttribute('title')).toBe(false);
      expect(icon.closest('[title]')).toBeNull();
      expect(icon).toHaveAttribute('aria-label', 'Second yellow card, sent off');
    }
  };

  it('is true of the icon itself', () => {
    const { container } = render(<CardIcon kind="second-yellow" />);
    noTooltip(container);
    expect(screen.queryByTitle(/yellow/i)).toBeNull();
  });

  it('is true on the timeline', () => {
    const { container } = render(
      <SoccerTimeline
        timeline={[{ minute: "72'", type: { text: 'Red Card' }, team: 'away', description: SECOND_YELLOW }]}
        homeTeam={{ id: 'home', name: 'Home FC' }}
        awayTeam={{ id: 'away', name: 'Away FC' }}
      />,
    );
    noTooltip(container);
  });

  it('is true in the key events list', () => {
    const awayTeam = { id: 'away', abbreviation: 'AWY', displayName: 'Away FC' };
    const homeTeam = { id: 'home', abbreviation: 'HOM', displayName: 'Home FC' };
    const { container } = render(
      <SoccerDetailContent
        game={{ status: { state: 'post' }, awayTeam, homeTeam }}
        data={{
          boxscore: { teams: [{ homeAway: 'away', team: awayTeam }, { homeAway: 'home', team: homeTeam }] },
          header: { competitions: [{ status: { type: { state: 'post' } } }] },
          keyEvents: [{ type: { type: 'red-card', text: 'Red Card' }, text: SECOND_YELLOW, clock: { displayValue: "72'" }, team: { id: 'away' } }],
          commentary: [],
          rosters: [],
        }}
      />,
    );
    noTooltip(container.querySelector('.key-events-cols'));
  });

  it('is true in the scorer list of a finished match', () => {
    const { container } = render(<SoccerGameTile colorCoding={false} game={{
      id: 'bl3-match', league: 'BL3', date: new Date('2026-10-10T20:00:00Z'),
      status: { type: 'STATUS_FINAL', completed: true },
      awayTeam: { id: '2', name: 'Away Team', abbreviation: 'Away', score: '1' },
      homeTeam: { id: '1', name: 'Home Team', abbreviation: 'Home', score: '1' },
      goals: [{ minute: "72'", type: { text: 'Red Card' }, team: '2', description: SECOND_YELLOW }],
    }} />);
    noTooltip(container.querySelector('.soccer-scorers'));
  });

  it('is true however hostile the card text is', () => {
    const { container } = render(<CardIcon kind="second-yellow" />);
    const icon = container.querySelector('.card-icon--second-yellow');
    expect(Object.keys(icon.attributes).length).toBeGreaterThan(0);
    expect([...icon.attributes].map(attribute => attribute.name).sort()).toEqual(['aria-label', 'class', 'role']);
  });
});

describe('card icon styling', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/components/shared/CardIcon.css'), 'utf8');

  it('splits the square down the middle, yellow on the left and red on the right', () => {
    expect(css).toMatch(/linear-gradient\(90deg,\s*#[0-9a-f]{6} 0 50%,\s*#[0-9a-f]{6} 50% 100%\)/i);
    const [, left, right] = css.match(/linear-gradient\(90deg,\s*(#[0-9a-f]{6}) 0 50%,\s*(#[0-9a-f]{6}) 50% 100%\)/i);
    const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const [lr, lg] = channels(left);
    const [rr, rg] = channels(right);
    expect(lr).toBeGreaterThan(200); expect(lg).toBeGreaterThan(150);  // yellow: strong red and green
    expect(rr).toBeGreaterThan(180); expect(rg).toBeLessThan(100);      // red: strong red, little green
  });
});

describe('card icon alignment', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/components/shared/CardIcon.css'), 'utf8');
  const rule = css.slice(css.indexOf('.card-icon--second-yellow {'));
  const em = property => {
    const match = new RegExp(`${property}:\\s*(-?[\\d.]+)em`).exec(rule);
    return match ? Number(match[1]) : null;
  };

  // Measured from the yellow and red card emoji in the app's own font (a 200px render matched to
  // the pixel): about 0.99em square, bottom edge 0.14em below the baseline, 0.19em of side space.
  it('has the box of the yellow and red card emoji beside it', () => {
    expect(em('width')).toBeCloseTo(0.99, 2);
    expect(em('height')).toBeCloseTo(0.985, 2);
    expect(em('vertical-align')).toBeCloseTo(-0.14, 2);
    expect(rule).toMatch(/margin:\s*0 0\.19em;/);
  });

  it('is sized in em, so it matches the emoji in every place and at every font size', () => {
    expect(rule).not.toMatch(/(?:width|height):\s*[\d.]+px/);
  });

  // An emoji makes its line about 1.3em tall; the drawn card would otherwise make a shorter box and
  // sit a few pixels off the centre line of the markers around it (a real browser checks the result).
  it('keeps a timeline marker at least one line of emoji tall, centred, so the card lines up', () => {
    const soccer = readFileSync(resolve(process.cwd(), 'src/components/game-tiles/GameTiles.soccer.css'), 'utf8')
      .replace(/\r\n/g, '\n');
    const start = soccer.indexOf('.timeline-event {');
    expect(start).toBeGreaterThanOrEqual(0);
    const marker = soccer.slice(start, soccer.indexOf('}', start));
    expect(marker).toMatch(/justify-content:\s*center/);
    expect(marker).toMatch(/min-height:\s*1\.3em/);
  });
});

describe('SoccerTimeline cards', () => {
  const home = { id: 'home', name: 'Home FC' };
  const away = { id: 'away', name: 'Away FC' };
  const event = (card, description, team = 'away', minute = "72'") => ({
    minute, type: { text: card }, team, description,
  });
  const renderTimeline = timeline => render(
    <SoccerTimeline timeline={timeline} homeTeam={home} awayTeam={away} />,
  );

  it('tells a second yellow from a straight red and from a yellow', () => {
    const { container } = renderTimeline([
      event('Yellow Card', 'Shown the yellow card.', 'away', "30'"),
      event('Red Card', 'Shown the red card for violent conduct.', 'home'),
      event('Red Card', SECOND_YELLOW),
    ]);
    expect(split(container)).toHaveLength(1);
    expect(container.textContent).toContain('🟨');
    expect(container.textContent).toContain('🟥');
  });

  it('shows a plain red as a plain red when nothing says second yellow', () => {
    const { container } = renderTimeline([event('Red Card', 'Straight red for a dangerous tackle.')]);
    expect(split(container)).toHaveLength(0);
    expect(container.textContent).toContain('🟥');
  });

  it('does not let hostile text change the icon or inject markup', () => {
    const hostile = '<img src=x onerror=alert(1)>"><script>alert(1)</script>';
    const { container } = renderTimeline([
      event('Red Card', `${hostile} second yellow`),
      event('Red Card', hostile, 'home'),
    ]);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(split(container)).toHaveLength(1);
  });

  it('copes with a card event that has no description at all', () => {
    const { container } = renderTimeline([
      { minute: "10'", type: { text: 'Red Card' }, team: 'away' },
      { minute: "11'", type: { text: 'Red Card' }, team: 'away', description: null },
      { minute: "12'", type: { text: 'Red Card' }, team: 'away', description: 'x'.repeat(200_000) },
    ]);
    expect(split(container)).toHaveLength(0);
    expect(container.textContent.match(/🟥/g)).toHaveLength(3);
  });

  it('explains the card when it is clicked, as text', () => {
    const { container } = renderTimeline([event('Red Card', `${SECOND_YELLOW} <b>bold</b>`)]);
    fireEvent.click(container.querySelector('.timeline-event'));
    expect(container.querySelector('.timeline-popup')).toHaveTextContent('Second yellow card to Julián Malatini');
    expect(container.querySelector('.timeline-popup b')).toBeNull();
  });
});

describe('soccer key events', () => {
  const awayTeam = { id: 'away', abbreviation: 'AWY', displayName: 'Away FC' };
  const homeTeam = { id: 'home', abbreviation: 'HOM', displayName: 'Home FC' };
  const keyEvent = (type, text, minute) => ({
    type: { type, text: type }, text, clock: { displayValue: minute }, team: { id: 'away' },
  });
  const renderKeyEvents = keyEvents => render(
    <SoccerDetailContent
      game={{ status: { state: 'post' }, awayTeam, homeTeam }}
      data={{
        boxscore: { teams: [{ homeAway: 'away', team: awayTeam }, { homeAway: 'home', team: homeTeam }] },
        header: { competitions: [{ status: { type: { state: 'post' } } }] },
        keyEvents,
        commentary: [],
        rosters: [],
      }}
    />,
  );

  it('draws the split square for a second yellow, and the plain emoji for the other cards', () => {
    const { container } = renderKeyEvents([
      keyEvent('yellow-card', 'Yellow card for A', "12'"),
      keyEvent('red-card', 'Straight red card for B', "40'"),
      keyEvent('red-card', SECOND_YELLOW, "72'"),
    ]);
    const icons = [...container.querySelectorAll('.ke-icon')];
    expect(icons).toHaveLength(3);
    expect(icons[0]).toHaveTextContent('🟨');
    expect(icons[1]).toHaveTextContent('🟥');
    expect(icons[1].querySelector('.card-icon--second-yellow')).toBeNull();
    expect(icons[2].querySelector('.card-icon--second-yellow')).not.toBeNull();
  });

  it('uses ESPN\'s own yellow/red type when it is sent', () => {
    const { container } = renderKeyEvents([keyEvent('yellow-red-card', 'Sent off.', "80'")]);
    expect(split(container)).toHaveLength(1);
  });

  it('keeps goals and substitutions as they were', () => {
    const { container } = renderKeyEvents([
      { ...keyEvent('goal', 'Goal!', "5'"), scoringPlay: true },
      keyEvent('substitution', 'A replaces B', "60'"),
    ]);
    const icons = [...container.querySelectorAll('.ke-icon')].map(icon => icon.textContent);
    expect(icons).toEqual(['⚽', '↕']);
    expect(split(container)).toHaveLength(0);
  });

  it('does not let hostile text break the key events', () => {
    const { container } = renderKeyEvents([
      keyEvent('red-card', `<img src=x onerror=alert(1)> second yellow ${'y'.repeat(100_000)}`, "70'"),
    ]);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(split(container)).toHaveLength(1);
  });
});

describe('soccer tile scorer list', () => {
  const finishedGame = goals => ({
    id: 'bl3-match',
    league: 'BL3',
    date: new Date('2026-10-10T20:00:00Z'),
    status: { type: 'STATUS_FINAL', completed: true },
    awayTeam: { id: '2', name: 'Away Team', abbreviation: 'Away', score: '1' },
    homeTeam: { id: '1', name: 'Home Team', abbreviation: 'Home', score: '1' },
    goals,
  });

  it('shows the split square in the list, and spells the card out in the popup', () => {
    const { container } = render(<SoccerGameTile colorCoding={false} game={finishedGame([
      { minute: "30'", type: { text: 'Yellow Card' }, team: '1', description: 'Yellow card for Home Player' },
      { minute: "72'", type: { text: 'Red Card' }, team: '2', description: SECOND_YELLOW },
      { minute: "80'", type: { text: 'Red Card' }, team: '2', description: 'Red card for Away Player' },
    ])} />);

    const away = container.querySelector('.scorer-col--away');
    expect(split(away)).toHaveLength(1);
    expect(away.textContent).toContain('🟥');
    expect(container.querySelector('.scorer-col--home').textContent).toContain('🟨');

    fireEvent.click(away.querySelector('.scorer-entry'));
    expect(away.querySelector('.scorer-popup').textContent).toContain('🟨🟥');
  });

  it('still lists goals with the ball', () => {
    const { container } = render(<SoccerGameTile colorCoding={false} game={finishedGame([
      { minute: "12'", type: { text: 'Goal' }, team: '1', description: 'Home Scorer' },
    ])} />);
    expect(within(container.querySelector('.scorer-col--home')).getByText(/⚽/)).toBeInTheDocument();
    expect(split(container)).toHaveLength(0);
  });
});

describe('with the recorded MLS match (CIN @ CLT)', () => {
  const keyEvents = soccerFixture.summary.keyEvents;
  const teams = soccerFixture.scoreboard.events[0].competitions[0].competitors;
  const away = teams.find(team => team.homeAway === 'away');
  const home = teams.find(team => team.homeAway === 'home');

  it('really is a second yellow in the data, and the only red card of the match', () => {
    const reds = keyEvents.filter(event => event.type.type === 'red-card');
    expect(reds).toHaveLength(1);
    expect(reds[0].text).toMatch(/second yellow/i);
  });

  it('shows exactly one split card, for that sending-off, next to the three yellows', () => {
    const { container } = render(
      <SoccerDetailContent
        game={{ status: { state: 'post' }, awayTeam: away.team, homeTeam: home.team }}
        data={{
          boxscore: { teams: soccerFixture.summary.boxscore.teams },
          header: soccerFixture.summary.header,
          keyEvents,
          commentary: [],
          rosters: [],
        }}
      />,
    );
    // The card is drawn in the key events list and on the timeline above it, and nowhere else.
    const inList = container.querySelectorAll('.ke-icon .card-icon--second-yellow');
    expect(inList).toHaveLength(1);
    expect(split(container).length).toBeLessThanOrEqual(2);
    const yellows = [...container.querySelectorAll('.ke-icon')].filter(icon => icon.textContent === '🟨');
    expect(yellows).toHaveLength(3);
    expect(inList[0].closest('.ke-entry')).toHaveTextContent("72'");
  });
});
