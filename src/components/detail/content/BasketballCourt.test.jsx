import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BasketballCourt, PlayList } from './BasketballCourt';

describe('BasketballCourt', () => {
  const game = {
    homeTeam: { id: 'home', abbreviation: 'HOM', logo: '/home.png' },
    awayTeam: { id: 'away', abbreviation: 'AWY', logo: '/away.png' }
  };

  it('draws made, foul and turnover circles with the same outer radius', () => {
    const plays = [
      { id: 'm', team: { id: 'home' }, shootingPlay: true, scoringPlay: true, scoreValue: 2,
        coordinate: { x: 25, y: 70 }, type: { text: 'Jump Shot' } },
      { id: 'f', team: { id: 'home' }, coordinate: { x: 20, y: 60 }, type: { text: 'Personal Foul' }, text: 'Personal foul' },
      { id: 't', team: { id: 'away' }, coordinate: { x: 30, y: 30 }, type: { text: 'Turnover' }, text: 'Bad pass turnover' }
    ];
    const { container } = render(<BasketballCourt plays={plays} game={game} isLive />);
    const outer = (sel) => {
      const c = container.querySelector(`${sel} circle`);
      expect(c, sel).not.toBeNull();
      return Number(c.getAttribute('r')) + (c.getAttribute('fill') === 'none' ? Number(c.getAttribute('stroke-width')) / 2 : 0);
    };
    const made = outer('.made-shot-marker');
    expect(made).toBeGreaterThan(0);
    expect(outer('.foul-marker')).toBe(made);
    expect(outer('.turnover-marker')).toBe(made);
  });

  it('removes court labels and shows made shots as same-size solid markers', () => {
    const plays = [
      {
        id: 'made',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 2,
        coordinate: { x: 25, y: 70 },
        type: { text: 'Jump Shot' }
      },
      {
        id: 'missed',
        team: { id: 'away' },
        shootingPlay: true,
        scoringPlay: false,
        coordinate: { x: 25, y: 20 },
        type: { text: 'Jump Shot' }
      }
    ];
    const { container } = render(<BasketballCourt plays={plays} game={game} isLive />);

    expect(container.querySelector('.bball-court-overlay text')).toBeNull();

    const madeMarker = container.querySelector('.made-shot-marker');
    expect(madeMarker.querySelector('image')).toBeNull();
    expect(madeMarker.querySelector('circle').getAttribute('r')).toBe('8');
    expect(madeMarker.querySelector('circle').getAttribute('fill')).toBe('#3182ce');
    expect(container.querySelector('.bball-court-legend circle').getAttribute('fill')).toBe('#3182ce');

    const missedMarker = container.querySelector('.missed-shot-marker');
    expect(missedMarker.querySelector('line').getAttribute('x1')).toBe('-5');
    expect(missedMarker.querySelector('line').getAttribute('stroke-width')).toBe('2');
  });

  it.each([
    ['NCAAW', 'ncaaw-light.svg'],
    ['NCAAM', 'ncaam-light.svg'],
  ])('uses the correct perspective court for %s and maps shots to its floor coordinates', (league, courtAsset) => {
    const plays = [
      {
        id: 'ncaaw-shot',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 3,
        coordinate: { x: 25, y: 47 },
        type: { text: 'Three Point Jumper' }
      }
    ];
    const { container } = render(
      <BasketballCourt
        plays={plays}
        game={{ ...game, league }}
      />
    );

    expect(container.querySelector('.bball-court-bg').getAttribute('src')).toContain(courtAsset);
    expect(container.querySelector('.bball-court-overlay').getAttribute('viewBox')).toBe('0 120 722 130');
    expect(container.querySelector('.bball-court-container').style.aspectRatio).toBe('722 / 130');
    expect(container.querySelector('.bball-court-container')).toHaveClass('college-court');
    const position = container.querySelector('.made-shot-marker').getAttribute('transform');
    const [x, y] = position.match(/[0-9.]+/g).map(Number);
    // Home attacks the right basket: 47 ft from the rim = 52.25 ft from baseline = 41.75 ft from the left baseline.
    expect(x).toBeCloseTo(331.08, 1);
    expect(y).toBeCloseTo(181.21, 2);
  });

  it.each([
    ['NCAAM', 'college-court'],
    ['NBA', 'bball-court-container'],
  ])('maps shot coordinates with the correct vertical orientation for %s', (league, courtClass) => {
    const plays = [
      {
        id: 'lower-half-coordinate',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: false,
        coordinate: { x: 10, y: 70 },
        type: { text: 'Jump Shot' }
      },
      {
        id: 'upper-half-coordinate',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: false,
        coordinate: { x: 40, y: 70 },
        type: { text: 'Jump Shot' }
      },
    ];
    const { container } = render(
      <BasketballCourt plays={plays} game={{ ...game, league }} />
    );
    const markers = [...container.querySelectorAll('.missed-shot-marker')];
    const getY = marker => Number(marker.getAttribute('transform').match(/,([\d.]+)\)$/)[1]);
    const [firstY, secondY] = markers.map(getY);

    expect(container.querySelector('.bball-court-container')).toHaveClass(courtClass);
    expect(firstY).toBeGreaterThan(secondY);
  });

  it('maps NBA shot coordinates from each attacking basket toward midcourt', () => {
    const plays = [
      {
        id: 'away-near-basket',
        team: { id: 'away' },
        shootingPlay: true,
        coordinate: { x: 25, y: 1 },
      },
      {
        id: 'home-near-basket',
        team: { id: 'home' },
        shootingPlay: true,
        coordinate: { x: 25, y: 1 },
      },
      {
        id: 'away-midcourt',
        team: { id: 'away' },
        shootingPlay: true,
        coordinate: { x: 25, y: 47 },
      },
    ];
    const { container } = render(
      <BasketballCourt plays={plays} game={{ ...game, league: 'NBA' }} />
    );
    const positions = [...container.querySelectorAll('.missed-shot-marker')]
      .map(marker => marker.getAttribute('transform').match(/[0-9.]+/g).map(Number));

    expect(container.querySelector('.bball-court-bg').getAttribute('src')).toContain('nba-light.svg');
    expect(container.querySelector('.bball-court-overlay').getAttribute('viewBox')).toBe('0 120 722 130');
    expect(container.querySelector('.bball-court-container')).toHaveClass('perspective-court');
    expect(container.querySelector('.bball-court-container').style.aspectRatio).toBe('722 / 130');
    // ESPN's y is measured from the rim, which is 5.25 ft in front of the baseline.
    expect(positions[0][0]).toBeCloseTo(128.07, 2);
    expect(positions[1][0]).toBeCloseTo(594.13, 2);
    expect(positions[2][0]).toBeCloseTo(391.12, 2);
    expect(positions.every(([, y]) => Number.isFinite(y))).toBe(true);
  });

  it.each(['NBA', 'NCAAM', 'NCAAW'])('shows blocked shots, turnovers and steals for %s', league => {
    const plays = [
      {
        id: 'made-shot',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 2,
        coordinate: { x: 25, y: 10 },
        type: { text: 'Jump Shot' },
      },
      {
        id: 'missed-shot',
        team: { id: 'away' },
        shootingPlay: true,
        coordinate: { x: 25, y: 20 },
        type: { text: 'Jump Shot' },
      },
      {
        id: 'blocked-shot',
        team: { id: 'away' },
        shootingPlay: true,
        coordinate: { x: 26, y: 2 },
        type: { text: 'Layup Shot' },
        text: "Defender blocks Player's layup",
      },
      {
        id: 'turnover-with-steal',
        team: { id: 'home' },
        coordinate: { x: 38, y: 27 },
        type: { text: 'Bad Pass\nTurnover' },
        text: 'Player bad pass turnover (Opponent steals)',
      },
      {
        id: 'steal',
        team: { id: 'away' },
        coordinate: { x: 22, y: 5 },
        type: { text: 'Steal' },
        text: 'Player steals the ball',
      },
      {
        id: 'foul',
        team: { id: 'away' },
        coordinate: { x: 24, y: 12 },
        type: { text: 'Personal Foul' },
        text: 'Player commits a foul',
      },
      {
        id: 'turnover-without-coordinate',
        type: { text: 'Turnover' },
        text: 'Player loses the ball',
      },
    ];
    const { container } = render(
      <BasketballCourt plays={plays} game={{ ...game, league }} />
    );

    expect(container.querySelectorAll('.made-shot-marker')).toHaveLength(1);
    expect(container.querySelectorAll('.missed-shot-marker')).toHaveLength(2);
    expect(container.querySelectorAll('.blocked-shot-marker')).toHaveLength(1);
    expect(container.querySelectorAll('.blocked-shot-marker line')).toHaveLength(2);
    expect(container.querySelectorAll('.turnover-marker')).toHaveLength(2);
    expect(container.querySelector('.turnover-marker circle').getAttribute('fill')).toBe('none');
    expect(container.querySelectorAll('.foul-marker')).toHaveLength(1);
    expect(container.querySelector('.foul-marker circle').getAttribute('fill')).toBe('#e53e3e');
    expect(container.querySelector('.bball-court-count').textContent).toBe('1/3 FG (33%)');
    expect(screen.getByText('Turnover / Steal')).toBeInTheDocument();
    expect(screen.getByText('Foul')).toBeInTheDocument();
  });

  it('uses the same vertical orientation for both teams', () => {
    const plays = [
      {
        id: 'away',
        team: { id: 'away' },
        shootingPlay: true,
        scoringPlay: false,
        coordinate: { x: 10, y: 20 },
        type: { text: 'Jump Shot' }
      },
      {
        id: 'home',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: false,
        coordinate: { x: 10, y: 20 },
        type: { text: 'Jump Shot' }
      },
    ];
    const { container } = render(
      <BasketballCourt plays={plays} game={{ ...game, league: 'NCAAM' }} />
    );
    const [awayMarker, homeMarker] = container.querySelectorAll('.missed-shot-marker');
    const getPosition = marker => marker.getAttribute('transform').match(/[0-9.]+/g).map(Number);
    const [awayX, awayY] = getPosition(awayMarker);
    const [homeX, homeY] = getPosition(homeMarker);

    expect(awayY).toBeCloseTo(homeY, 2);
    expect(awayX).toBeLessThan(homeX);
  });

  it('projects college shot coordinates onto the SVG court perspective corners', () => {
    // y = -5.25 is the baseline itself (rim-relative); y = 88.75 is the opposite baseline.
    const plays = [
      { id: 'far-top', team: { id: 'away' }, shootingPlay: true, coordinate: { x: 50, y: -5.25 } },
      { id: 'far-bottom', team: { id: 'away' }, shootingPlay: true, coordinate: { x: 0, y: -5.25 } },
      { id: 'near-bottom', team: { id: 'away' }, shootingPlay: true, coordinate: { x: 0, y: 88.75 } },
      { id: 'near-top', team: { id: 'away' }, shootingPlay: true, coordinate: { x: 50, y: 88.75 } },
    ];
    const { container } = render(
      <BasketballCourt plays={plays} game={{ ...game, league: 'NCAAM' }} />
    );
    const positions = [...container.querySelectorAll('.missed-shot-marker')]
      .map(marker => marker.getAttribute('transform').match(/[0-9.]+/g).map(Number));

    expect(positions[0][0]).toBeCloseTo(105.77, 2);
    expect(positions[0][1]).toBeCloseTo(124.76, 2);
    expect(positions[1][0]).toBeCloseTo(77.39, 2);
    expect(positions[1][1]).toBeCloseTo(243.94, 2);
    expect(positions[2][0]).toBeCloseTo(644.8, 2);
    expect(positions[2][1]).toBeCloseTo(243.94, 2);
    expect(positions[3][0]).toBeCloseTo(616.43, 2);
    expect(positions[3][1]).toBeCloseTo(124.76, 2);
  });

  it('labels made and missed free throws consistently in Play by Play', () => {
    const plays = [
      {
        id: 'made-free-throw',
        type: { text: 'MadeFreeThrow' },
        text: 'Player makes free throw 1 of 2',
        team: { id: 'home' },
      },
      {
        id: 'missed-free-throw',
        type: { text: 'MadeFreeThrow' },
        text: 'Player misses free throw 2 of 2',
        team: { id: 'home' },
      },
    ];
    render(<PlayList plays={plays} game={game} />);

    expect(screen.getAllByText('Free Throw')).toHaveLength(2);
    expect(screen.getByText('Player misses free throw 2 of 2')).toBeInTheDocument();
  });

  it('shows made and missed free throws at the free-throw line without feed coordinates', () => {
    const plays = [
      {
        id: 'made-free-throw',
        type: { text: 'MadeFreeThrow' },
        text: 'Player makes free throw 1 of 2',
        scoringPlay: true,
        scoreValue: 1,
        team: { id: 'home' },
      },
      {
        id: 'missed-free-throw',
        type: { text: 'MadeFreeThrow' },
        text: 'Player misses free throw 2 of 2',
        scoringPlay: false,
        scoreValue: 0,
        team: { id: 'away' },
      },
    ];
    const { container } = render(<BasketballCourt plays={plays} game={game} />);

    expect(container.querySelectorAll('.made-shot-marker')).toHaveLength(1);
    expect(container.querySelectorAll('.missed-shot-marker')).toHaveLength(1);
    expect(container.querySelector('.made-shot-marker').getAttribute('transform')).not.toBe(
      container.querySelector('.missed-shot-marker').getAttribute('transform')
    );
  });

  it.each(['NBA', 'NCAAM'])('treats ESPN’s { x: 25, y: 0 } free-throw coordinate as a placeholder for %s', league => {
    const plays = [
      {
        id: 'espn-placeholder',
        type: { text: 'MadeFreeThrow' },
        text: 'Player misses free throw 1 of 2',
        shootingPlay: true,
        scoringPlay: false,
        scoreValue: 1,
        coordinate: { x: 25, y: 0 },
        team: { id: 'home' },
      },
      {
        id: 'missing-coordinate',
        type: { text: 'MadeFreeThrow' },
        text: 'Player misses free throw 2 of 2',
        shootingPlay: true,
        scoringPlay: false,
        scoreValue: 1,
        team: { id: 'home' },
      },
    ];
    const { container } = render(
      <BasketballCourt plays={plays} game={{ ...game, league }} />
    );
    const markers = container.querySelectorAll('.missed-shot-marker');

    expect(markers).toHaveLength(2);
    expect(markers[0].getAttribute('transform')).toBe(markers[1].getAttribute('transform'));
  });

  describe('rim-relative coordinates', () => {
    const getPos = el => el.getAttribute('transform').match(/-?[0-9.]+/g).map(Number);
    const render_ = (plays, league = 'NBA') =>
      render(<BasketballCourt plays={plays} game={{ ...game, league }} />).container;

    it.each(['NBA', 'NCAAM'])('draws a dunk (y = 0) at the rim, not behind it, for %s', league => {
      const c = render_([
        { id: 'a', team: { id: 'away' }, shootingPlay: true, coordinate: { x: 25, y: 0 } },
        { id: 'h', team: { id: 'home' }, shootingPlay: true, coordinate: { x: 25, y: 0 } },
      ], league);
      const [away, home] = [...c.querySelectorAll('.missed-shot-marker')].map(getPos);
      expect(away[0]).toBeCloseTo(122.35, 1);   // rim floor point, left basket
      expect(home[0]).toBeCloseTo(599.85, 1);   // rim floor point, right basket
    });

    it('places a defensive foul on the half the opponent is attacking', () => {
      const c = render_([
        { id: 'shot-away', team: { id: 'away' }, shootingPlay: true, coordinate: { x: 25, y: 2 } },
        // Home defends the left basket, so its shooting foul is measured from that basket.
        { id: 'foul-home', team: { id: 'home' }, coordinate: { x: 25, y: 2 }, type: { text: 'Shooting Foul' }, text: 'Home shooting foul' },
      ]);
      const shot = getPos(c.querySelector('.missed-shot-marker'));
      const foul = getPos(c.querySelector('.foul-marker'));
      expect(foul[0]).toBeCloseTo(shot[0], 2);
    });

    it('keeps an offensive foul on its own team half', () => {
      const c = render_([
        { id: 'o-foul', team: { id: 'home' }, coordinate: { x: 25, y: 2 }, type: { text: 'Offensive Foul' }, text: 'Home offensive foul' },
        { id: 'p-foul', team: { id: 'home' }, coordinate: { x: 25, y: 2 }, type: { text: 'Personal Foul' }, text: 'Home personal foul' },
      ]);
      const [offensive, personal] = [...c.querySelectorAll('.foul-marker')].map(getPos);
      expect(offensive[0]).toBeGreaterThan(361);  // right half
      expect(personal[0]).toBeLessThan(361);      // left half (away team is attacking)
    });

    it('draws the free-throw placeholder on the free-throw line', () => {
      const c = render_([
        { id: 'ft', team: { id: 'away' }, type: { text: 'MadeFreeThrow' }, text: 'Player misses free throw 1 of 2', shootingPlay: true },
      ]);
      expect(getPos(c.querySelector('.missed-shot-marker'))[0]).toBeCloseTo(200.98, 1);
    });
  });

  describe('marker tooltip', () => {
    const plays = [
      {
        id: 'layup',
        team: { id: 'home' },
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 2,
        coordinate: { x: 25, y: 1 },
        period: { number: 1 },
        clock: { displayValue: '17:52' },
        type: { text: 'LayUpShot' },
        text: 'Player makes layup',
      },
    ];

    it('renders outside the clipped court container so it cannot be cut off', () => {
      const { container } = render(<BasketballCourt plays={plays} game={{ ...game, league: 'NBA' }} />);
      fireEvent.mouseEnter(container.querySelector('.made-shot-marker'));

      const tooltip = document.body.querySelector('.court-tooltip');
      expect(tooltip).not.toBeNull();
      expect(container.querySelector('.bball-court-container').contains(tooltip)).toBe(false);
      expect(tooltip.parentElement).toBe(document.body);
      expect(tooltip).toHaveTextContent('LayUpShot');
      expect(tooltip).toHaveTextContent('Q1 17:52');
    });

    it('is removed when the pointer leaves the court or the page scrolls', () => {
      const { container } = render(<BasketballCourt plays={plays} game={{ ...game, league: 'NBA' }} />);
      fireEvent.mouseEnter(container.querySelector('.made-shot-marker'));
      fireEvent.mouseLeave(container.querySelector('.bball-court-container'));
      expect(document.body.querySelector('.court-tooltip')).toBeNull();

      fireEvent.mouseEnter(container.querySelector('.made-shot-marker'));
      expect(document.body.querySelector('.court-tooltip')).not.toBeNull();
      fireEvent.scroll(window);
      expect(document.body.querySelector('.court-tooltip')).toBeNull();
    });

    it('labels free throws as "Free Throw" in the tooltip', () => {
      const ftPlays = [{
        id: 'ft',
        team: { id: 'home' },
        type: { text: 'MadeFreeThrow' },
        text: 'Player misses free throw 2 of 2',
        shootingPlay: true,
        coordinate: { x: 25, y: 0 },
      }];
      const { container } = render(<BasketballCourt plays={ftPlays} game={{ ...game, league: 'NBA' }} />);
      fireEvent.mouseEnter(container.querySelector('.missed-shot-marker'));

      const type = document.body.querySelector('.court-tooltip-type');
      expect(type).toHaveTextContent('Free Throw');
      expect(type).not.toHaveTextContent('MadeFreeThrow');
    });
  });
});
