import React from 'react';
import { isPlayoffSeasonType, isBowlSeasonType, getRoundName } from '../../utils/gameHelpers';
import { showsRoundName } from '../../config/constants';

/**
 * Pre-season / playoffs / bowl / round / series-score pills for a game, tinted with the league colour.
 * Shared by the game tile header and the detail pane header so both always agree.
 */
const SeasonPhaseBadges = ({ game, color }) => {
  // Only the league colour is handed over; the stylesheet (index.css) derives the border, the tint
  // and the text colour from it, and lightens the text and border in dark mode so every sport's
  // badges stay readable on the dark tile.
  const badgeStyle = { '--badge-color': color };
  const seriesSummary = typeof game?.series?.summary === 'string' ? game.series.summary.trim() : '';
  const roundName = showsRoundName(game?.league) ? getRoundName(game?.seasonType) : '';

  return (
    <>
      {(game?.seasonType?.type === 1 || game?.seasonType?.slug === 'preseason') && (
        <span className="season-phase-badge" style={badgeStyle}>PRE-SEASON</span>
      )}
      {isPlayoffSeasonType(game?.seasonType) && (
        <span className="season-phase-badge" style={badgeStyle}>PLAYOFFS</span>
      )}
      {isBowlSeasonType(game?.seasonType) && (
        <span className="season-phase-badge" style={badgeStyle}>BOWL</span>
      )}
      {roundName && (
        <span className="season-phase-badge" style={badgeStyle}>{roundName}</span>
      )}
      {seriesSummary && (
        <span className="season-phase-badge" style={{ ...badgeStyle, textTransform: 'none', letterSpacing: 0 }}>
          {seriesSummary}
        </span>
      )}
    </>
  );
};

export default SeasonPhaseBadges;
