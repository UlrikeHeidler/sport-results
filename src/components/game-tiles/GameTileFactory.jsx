import React from 'react';
import { Draggable } from '@hello-pangea/dnd';
import { GameTileErrorBoundary } from '../ErrorBoundary';
import BaseGameTile from './BaseGameTile';
import BaseballGameTile from './BaseballGameTile';
import BasketballGameTile from './BasketballGameTile';
import FootballGameTile from './FootballGameTile';
import HockeyGameTile from './HockeyGameTile';
import SoccerGameTile from './SoccerGameTile';
import './GameTiles.css';
import { debug } from '../../utils/logger';
import { LEAGUE_INFO } from '../../config/constants';

const GameTileFactory = ({ game, index, colorCoding = true, isDragDisabled = true, provided, snapshot, isPinned = false, onTogglePin, isFavorite = false, isInDetailMode = false, onToggleDetailMode, onTeamClick }) => {
  // Select the appropriate tile component based on league/sport
  const getTileComponent = () => {
    const league = game.league.toLowerCase();
    
    // Every baseball competition in the league config (MLB, WBC, Little League World Series).
    if (LEAGUE_INFO[league]?.sport === 'Baseball') {
      return BaseballGameTile;
    }

    if (league === 'nba' || league === 'ncaam' || league === 'ncaaw') {
      return BasketballGameTile;
    }
    
    if (league === 'nfl' || league === 'fcs' || league === 'fbs') {
      return FootballGameTile;
    }
    
    if (LEAGUE_INFO[league]?.sport === 'Hockey') {
      return HockeyGameTile;
    }
    
    // Every soccer competition in the league config (OpenLigaDB's 3. Liga included).
    if (LEAGUE_INFO[league]?.sport === 'Soccer') {
      return SoccerGameTile;
    }
    
    // Default to base tile for any other sports
    return BaseGameTile;
  };

  const TileComponent = getTileComponent();
  
  /*debug('GameTileFactory rendering:', {
    componentType: TileComponent.name,
    league: game.league,
    hasSituation: !!game.situation,
    gameId: game.id
  });*/

  // Pass all props through to the specific tile component
  const componentProps = {
    game,
    index,
    colorCoding,
    isDragDisabled,
    isDragging: snapshot?.isDragging,
    refreshInterval: game.refreshInterval || 30,
    isPinned,
    onTogglePin,
    isFavorite,
    isInDetailMode,
    onToggleDetailMode,
    onTeamClick
  };

  return (
    <div
      ref={provided?.innerRef}
      {...provided?.draggableProps}
      {...provided?.dragHandleProps}
      className={`game-wrapper ${snapshot?.isDragging ? 'dragging' : ''}`}
    >
      <GameTileErrorBoundary game={game}>
        <TileComponent
          {...componentProps}
          colorCoding={colorCoding}
          isDragDisabled={isDragDisabled}
          isDragging={snapshot?.isDragging}
        />
      </GameTileErrorBoundary>
    </div>
  );
};

export default GameTileFactory;