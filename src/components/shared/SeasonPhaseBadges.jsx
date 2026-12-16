import React from 'react';
import { isPlayoffSeasonType, isBowlSeasonType } from '../../utils/gameHelpers';

/**
 * Pre-season / playoffs / bowl / series-score pills for a game, tinted with the league colour.
 * Shared by the game tile header and the detail pane header so both always agree.
 */
const SeasonPhaseBadges = ({ game, color }) => {
  const badgeStyle = {
    borderColor: color,
    background: `${color}22`,
    color,
  };
  const seriesSummary = typeof game?.series?.summary === 'string' ? game.series.summary.trim() : '';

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
      {seriesSummary && (
        <span className="season-phase-badge" style={{ ...badgeStyle, textTransform: 'none', letterSpacing: 0 }}>
          {seriesSummary}
        </span>
      )}
    </>
  );
};

export default SeasonPhaseBadges;
