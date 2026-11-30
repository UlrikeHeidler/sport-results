/* @vitest-environment jsdom */

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SoccerTimeline, getTimelinePosition } from '../SoccerTimeline';

describe('getTimelinePosition', () => {
  it.each([
    [undefined, 'regular', 0],
    ['', 'regular', 0],
    ['not a minute', 'regular', 0],
    ["1'", 'regular', 1],
    ["45'", 'regular', 50],
    ['90', 'regular', 100],
  ])('maps %p (%s) to %i%%', (minute, overTime, expected) => {
    expect(getTimelinePosition(minute, overTime)).toBe(expected);
  });

  it('adds stoppage time to the base minute', () => {
    // 45 + 2 = 47 of 90 -> 52%
    expect(getTimelinePosition('45+2', 'regular')).toBe(52);
    expect(getTimelinePosition("45'+2'", 'regular')).toBe(52);
  });

  it('never goes past 100%', () => {
    expect(getTimelinePosition("90'+8'", 'regular')).toBe(100);
    expect(getTimelinePosition("130'", 'overtime')).toBe(100);
  });

  it('scales against 120 minutes when the game went to overtime', () => {
    expect(getTimelinePosition("60'", 'overtime')).toBe(50);
    expect(getTimelinePosition("105'", 'overtime')).toBe(88);
  });

  it('defaults to a 90 minute scale', () => {
    expect(getTimelinePosition("45'")).toBe(50);
  });
});

describe('SoccerTimeline', () => {
  const homeTeam = { id: 'h1', name: 'Home FC', logo: 'https://example.com/home.png' };
  const awayTeam = { id: 'a1', name: 'Away United', logo: 'https://example.com/away.png' };

  const timeline = [
    { minute: "12'", type: { text: 'Goal' }, team: 'h1', description: 'Smith scores' },
    { minute: "34'", type: { text: 'Yellow Card' }, team: 'a1', description: 'Jones booked' },
    { minute: "60'", type: { text: 'Red Card' }, team: 'a1', description: 'Jones sent off' },
    { minute: "75'", type: { text: 'Substitution' }, team: 'h1', description: 'Lee on for Kim' },
  ];

  const renderTimeline = (props = {}) =>
    render(
      <SoccerTimeline timeline={timeline} homeTeam={homeTeam} awayTeam={awayTeam} {...props} />,
    );

  it('places each event in its own team row', () => {
    const { container } = renderTimeline();
    const homeRow = container.querySelector('.soccer-timeline-home');
    const awayRow = container.querySelector('.soccer-timeline-away');

    expect(homeRow.querySelectorAll('.timeline-event')).toHaveLength(2);
    expect(awayRow.querySelectorAll('.timeline-event')).toHaveLength(2);
    expect(homeRow).toHaveTextContent("12'");
    expect(homeRow).toHaveTextContent("75'");
    expect(awayRow).toHaveTextContent("34'");
    expect(awayRow).toHaveTextContent("60'");
  });

  it('ignores events that belong to neither team', () => {
    const { container } = renderTimeline({
      timeline: [{ minute: "5'", type: { text: 'Goal' }, team: 'someone-else', description: 'x' }],
    });
    expect(container.querySelectorAll('.timeline-event')).toHaveLength(0);
  });

  it('shows an icon for each event type', () => {
    renderTimeline();
    expect(screen.getByText('⚽')).toBeInTheDocument();
    expect(screen.getByText('🟨', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('🟥', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('🔄', { exact: false })).toBeInTheDocument();
  });

  it('treats "scored" events as goals and builds a class from the event type', () => {
    const { container } = renderTimeline({
      timeline: [{ minute: "88'", type: { text: 'Penalty - Scored' }, team: 'h1', description: 'pen' }],
    });
    expect(screen.getByText('⚽')).toBeInTheDocument();
    expect(container.querySelector('.timeline-penalty---scored')).not.toBeNull();
  });

  it('fades the goal icon when the goal was cancelled by VAR', () => {
    renderTimeline({
      timeline: [
        { minute: "10'", type: { text: 'Goal' }, team: 'h1', description: 'ruled out', varCancelled: true },
      ],
    });
    expect(screen.getByText('⚽')).toHaveStyle({ opacity: '0.2' });
  });

  it('does not fade a normal goal icon', () => {
    renderTimeline();
    expect(screen.getByText('⚽').style.opacity).toBe('');
  });

  it('copes with events that have no type or minute', () => {
    const { container } = renderTimeline({
      timeline: [{ team: 'h1', description: 'mystery' }],
    });
    expect(container.querySelectorAll('.timeline-event')).toHaveLength(1);
    expect(container.querySelector('.timeline-minute')).toBeNull();
  });

  it('shows the event description in a popup when an event is clicked', () => {
    const { container } = renderTimeline();
    expect(screen.queryByText('Smith scores')).not.toBeInTheDocument();

    fireEvent.click(container.querySelector('.soccer-timeline-home .timeline-event'));
    expect(screen.getByText('Smith scores', { exact: false })).toBeInTheDocument();
  });

  it('closes the popup when the same event is clicked again', () => {
    const { container } = renderTimeline();
    const event = container.querySelector('.soccer-timeline-home .timeline-event');

    fireEvent.click(event);
    expect(container.querySelector('.timeline-popup')).not.toBeNull();
    fireEvent.click(event);
    expect(container.querySelector('.timeline-popup')).toBeNull();
  });

  it('closes the popup when clicking elsewhere on the page', () => {
    const { container } = renderTimeline();
    fireEvent.click(container.querySelector('.soccer-timeline-home .timeline-event'));
    expect(container.querySelector('.timeline-popup')).not.toBeNull();

    fireEvent.click(document.body);
    expect(container.querySelector('.timeline-popup')).toBeNull();
  });

  it('only shows one popup at a time', () => {
    const { container } = renderTimeline();
    const events = container.querySelectorAll('.timeline-event');

    fireEvent.click(events[0]);
    fireEvent.click(events[1]);
    expect(container.querySelectorAll('.timeline-popup')).toHaveLength(1);
  });

  it('renders team logos with alt text', () => {
    renderTimeline();
    expect(screen.getByAltText('Home FC logo')).toHaveAttribute('src', 'https://example.com/home.png');
    expect(screen.getByAltText('Away United logo')).toHaveAttribute('src', 'https://example.com/away.png');
  });

  it('hides a logo that fails to load', () => {
    renderTimeline();
    const logo = screen.getByAltText('Home FC logo');
    fireEvent.error(logo);
    expect(logo.style.display).toBe('none');
  });

  it('renders without logos or team details', () => {
    const { container } = render(
      <SoccerTimeline timeline={timeline} homeTeam={{ id: 'h1' }} awayTeam={undefined} />,
    );
    expect(container.querySelector('img')).toBeNull();
    // Away events can't match an undefined team, home events still render.
    expect(container.querySelectorAll('.soccer-timeline-home .timeline-event')).toHaveLength(2);
    expect(container.querySelectorAll('.soccer-timeline-away .timeline-event')).toHaveLength(0);
  });
});
