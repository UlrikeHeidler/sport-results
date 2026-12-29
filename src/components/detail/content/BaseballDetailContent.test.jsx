import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BaseballDetailContent from './BaseballDetailContent';

describe('BaseballDetailContent live play-by-play', () => {
  const inningPlays = [1, 2, 3, 4, 5].flatMap(inning => [
    { id: `inning-${inning}`, period: { number: inning }, type: { text: 'Start Inning' }, text: `Top of the ${inning}${inning === 1 ? 'st' : inning === 2 ? 'nd' : inning === 3 ? 'rd' : 'th'} inning` },
    { id: `start-${inning}`, period: { number: inning }, type: { text: 'Start Batter/Pitcher' }, text: `Pitcher ${inning} pitches to Batter ${inning}` },
    { id: `pitch-${inning}`, period: { number: inning }, type: { text: 'Strike Looking' }, text: 'Pitch 1 : Strike 1 Looking' },
    { id: `result-${inning}`, period: { number: inning }, type: { text: 'Play Result' }, text: `Batter ${inning} struck out swinging.` },
  ]);
  const renderPlayByPlay = (situation, plays = inningPlays) => {
    const view = render(
      <BaseballDetailContent
        game={{ id: 'baseball-game', league: 'mlb', status: { type: 'STATUS_IN_PROGRESS' }, situation }}
        data={{ plays, boxscore: { teams: [], players: [] } }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Play-by-Play' }));
    return view;
  };

  it('shows the batter from the start-batter event before the at-bat result', () => {
    render(
      <BaseballDetailContent
        game={{
          id: 'baseball-game',
          league: 'mlb',
          status: { type: 'STATUS_IN_PROGRESS' },
        }}
        data={{
          plays: [
            { id: 'inning-2', period: { number: 2 }, type: { text: 'Start Inning' }, text: 'Top of the 2nd inning' },
            { id: 'start-at-bat', period: { number: 2 }, type: { text: 'Start Batter/Pitcher' }, text: 'Drew Rasmussen pitches to William Contreras' },
            { id: 'pitch-1', period: { number: 2 }, type: { text: 'Strike Looking' }, text: 'Pitch 1 : Strike 1 Looking' },
          ],
          boxscore: { teams: [], players: [] },
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Play-by-Play' }));

    expect(screen.getByText('William Contreras')).toBeInTheDocument();
    expect(screen.getByTitle('Pitch 1 : Strike 1 Looking')).toBeInTheDocument();
  });

  it('collapses only innings older than the previous inning while the top half is active', () => {
    renderPlayByPlay({ inning: 5, isTopInning: true });

    for (const inning of ['1st', '2nd', '3rd']) {
      expect(screen.getByRole('button', { name: `${inning} Inning: expand inning` }))
        .toHaveAttribute('aria-expanded', 'false');
    }
    expect(screen.getByRole('button', { name: '4th Inning: collapse inning' }))
      .toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: '5th Inning: collapse inning' }))
      .toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the previous inning open through the top half, then collapses it at the bottom half', () => {
    const view = renderPlayByPlay({ inning: 5, isTopInning: true });
    expect(screen.getByText('Batter 4')).toBeInTheDocument();

    view.rerender(
      <BaseballDetailContent
        game={{
          id: 'baseball-game',
          league: 'mlb',
          status: { type: 'STATUS_IN_PROGRESS' },
          situation: { inning: 5, isTopInning: false },
        }}
        data={{ plays: inningPlays, boxscore: { teams: [], players: [] } }}
      />
    );

    expect(screen.getByRole('button', { name: '4th Inning: expand inning' }))
      .toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Batter 4')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '5th Inning: collapse inning' }))
      .toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Batter 5')).toBeInTheDocument();
  });

  it('lets the user manually expand and collapse an inning', () => {
    renderPlayByPlay({ inning: 5, isTopInning: false });

    const fourthInning = screen.getByRole('button', { name: '4th Inning: expand inning' });
    fireEvent.click(fourthInning);
    expect(fourthInning).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Batter 4')).toBeInTheDocument();

    fireEvent.click(fourthInning);
    expect(fourthInning).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Batter 4')).not.toBeInTheDocument();
  });

  it('shows a compact legend matching the pitch markers', () => {
    const { container } = renderPlayByPlay({ inning: 5, isTopInning: true });

    const legend = screen.getByRole('group', { name: 'Pitch result legend' });
    expect(legend).toHaveTextContent('Ball');
    expect(legend).toHaveTextContent('Swinging strike');
    expect(legend).toHaveTextContent('Called strike');
    expect(legend).toHaveTextContent('Foul ball');
    expect(legend).toHaveTextContent('In play');
    expect(legend.querySelector('.pitch--swing')).toBeInTheDocument();
    expect(legend.querySelector('.pitch--called')).toBeInTheDocument();
    expect(legend.querySelector('.pitch--foul')).toBeInTheDocument();
    expect(legend.querySelector('.pitch--inplay')).toBeInTheDocument();
    expect(container.querySelector('.detail-tabs').compareDocumentPosition(legend) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(legend.compareDocumentPosition(container.querySelector('.pbp-inning')) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
  });

  it('shows the full play result on hover and tap', () => {
    const detail = 'Alex Smith flied out to center fielder Jane Doe.';
    renderPlayByPlay({ inning: 1, isTopInning: false }, [
      { id: 'inning-1', period: { number: 1 }, text: 'Top of the 1st inning' },
      {
        id: 'result-1',
        period: { number: 1 },
        type: { text: 'Play Result' },
        text: detail,
      },
    ]);

    const outcome = screen.getByRole('button', { name: `FLY: ${detail}` });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(outcome);
    expect(screen.getByRole('tooltip')).toHaveTextContent(detail);
    fireEvent.mouseLeave(outcome);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.click(outcome);
    expect(screen.getByRole('tooltip')).toHaveTextContent(detail);
    fireEvent.keyDown(outcome, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
