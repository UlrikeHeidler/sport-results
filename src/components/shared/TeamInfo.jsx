/**
 * Reusable TeamInfo component
 * Consolidates team display logic previously duplicated across game tiles
 */

import React, { useState } from 'react';
import { isPlayoffSeasonType } from '../../utils/gameHelpers';
import { isPredominantlyDarkImageData } from '../../utils/imageContrast';
import './TeamInfo.css';

/**
 * TeamLogo component for consistent logo rendering
 */
export const TeamLogo = ({ team, size = 36 }) => {
  const [needsDarkModeBacking, setNeedsDarkModeBacking] = useState(false);
  const [corsEnabled, setCorsEnabled] = useState(true);
  if (!team?.logo) return null;

  const analyzeLogo = event => {
    const image = event.currentTarget;
    if (!image.naturalWidth || !image.naturalHeight) return;

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;

    const sampleSize = 40;
    const scale = Math.min(sampleSize / image.naturalWidth, sampleSize / image.naturalHeight);
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    canvas.width = sampleSize;
    canvas.height = sampleSize;

    try {
      context.drawImage(image, (sampleSize - width) / 2, (sampleSize - height) / 2, width, height);
      const { data } = context.getImageData(0, 0, sampleSize, sampleSize);
      setNeedsDarkModeBacking(isPredominantlyDarkImageData(data));
    } catch {
      // Cross-origin logos without pixel access remain visible without the optional backing.
      setNeedsDarkModeBacking(false);
    }
  };

  return (
    <img 
      key={corsEnabled ? 'cors' : 'fallback'}
      src={team.logo}
      crossOrigin={corsEnabled ? 'anonymous' : undefined}
      alt={`${team.name} logo`}
      title={team.name}
      className={`team-logo${needsDarkModeBacking ? ' team-logo--dark-backing' : ''}`}
      loading="lazy"
      decoding="async"
      width={size}
      height={size}
      onLoad={analyzeLogo}
      onError={(e) => {
        if (corsEnabled) {
          setCorsEnabled(false);
          return;
        }
        e.target.style.display = 'none';
      }}
    />
  );
};

/**
 * TeamRanking component for displaying team rankings
 */
export const TeamRanking = ({ team }) => {
  if (team?.ranking == null || isNaN(team.ranking) || team.ranking >= 26) {
    return null;
  }

  return (
    <div className="team-ranking" title={`Ranked #${team.ranking}`}>
      #{team.ranking}
    </div>
  );
};

/**
 * PossessionIndicator component for football games
 */
export const PossessionIndicator = ({ team, game, isHome }) => {
  // Only show possession indicator for football (NFL, FBS, FCS, NCAAF, CFB, etc)
  const leagueOrSport = (game?.league || game?.sport || '');
  const isFootball = /football|fbs|fcs|ncaaf|nfl|cfb/i.test(leagueOrSport);
  
  if (!isFootball) return null;

  let hasPossession = false;
  const situation = game?.situation || null;
  
  if (situation) {
    if (situation.possessionWhich) {
      if (situation.possessionWhich === 'home') hasPossession = !!isHome;
      else if (situation.possessionWhich === 'away') hasPossession = !isHome;
    } else if (situation?.lastPlay && situation?.lastPlay?.team?.id) {
      if (situation.lastPlay.team.id === team?.id) hasPossession = true;
    } else {
      const poss = situation.possession || situation.possessionLabel || null;
      if (poss) {
        const normalize = v => (v == null ? '' : String(v).toLowerCase());
        const possNorm = normalize(poss);
        const teamNorms = [team?.abbreviation, team?.name, team?.displayName].map(normalize);
        if (teamNorms.includes(possNorm)) hasPossession = true;
      }
    }
  }

  if (!hasPossession) return null;

  return (
    <span className="possession-marker" aria-hidden title="Has possession">
      🏈
    </span>
  );
};

/**
 * TeamName component with possession indicator and tooltip
 */
export const TeamName = ({ team, game, isHome, showPossession = true }) => {
  const hasPossession = showPossession && game && isFootballGame(game);
  const isPreseason = game?.seasonType?.type === 1 || game?.seasonType?.slug === 'preseason';
  const isPlayoffs = isPlayoffSeasonType(game?.seasonType);
  const showRecord = !isPreseason && !isPlayoffs;

  return (
    <div className={`team-details${isHome ? ' home' : ''}`}>
      <div className={`team-name${hasPossession ? ' has-possession' : ''}`}>
        <span className="abbrev">{team?.abbreviation}</span>
        {showPossession && <PossessionIndicator team={team} game={game} isHome={isHome} />}
        <span className="tooltip">{team?.name}</span>
      </div>
      {showRecord && team?.record && <span className="team-record">{team.record}</span>}
    </div>
  );
};

/**
 * Complete TeamInfo component combining all team display elements
 */
export const TeamInfo = ({ 
  team, 
  game, 
  isHome = false, 
  showRanking = true,
  showPossession = true,
  logoSize = 36 
}) => {
  return (
    <div className="team-info">
      <TeamLogo team={team} size={logoSize} />
      <TeamName 
        team={team} 
        game={game} 
        isHome={isHome} 
        showPossession={showPossession} 
      />
      {showRanking && <TeamRanking team={team} />}
    </div>
  );
};

/**
 * Utility function to check if game is football
 */
const isFootballGame = (game) => {
  const leagueOrSport = (game?.league || game?.sport || '');
  return /football|fbs|fcs|ncaaf|nfl|cfb/i.test(leagueOrSport);
};

export default TeamInfo;