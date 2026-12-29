import React from 'react';
import BaseGameTile from './BaseGameTile';
import { getDownSuffix } from '../../utils/gameHelpers';
import { getFootballFieldPosition } from '../../utils/footballFieldPosition';
import './GameTiles.football.css';
import { debug } from '../../utils/logger';

// 🏈 emoji tilted to show possession direction
// home = tip points upper-right (-30°), away = tip points upper-left (+30°)
const FootballIcon = ({ possession }) => {
  const rotation = possession === 'home' ? -360 : -90;
  return (
    <span
      style={{ transform: `rotate(${rotation}deg)`, display: 'block', fontSize: '20px', lineHeight: 1 }}
      aria-hidden="true"
    >
      🏈
    </span>
  );
};

const getSituationLabel = (situation, status) => {
  if (/halftime/i.test(status?.type ?? '')) return 'Halftime';
  if (/end.period/i.test(status?.type ?? '')) return status.shortDetail || 'End of period';

  const lastPlay = situation?.lastPlay;
  const playType = String(lastPlay?.type?.text ?? '').toLowerCase();
  const playText = typeof lastPlay === 'string' ? lastPlay : String(lastPlay?.text ?? '');
  const lastPlayDescription = `${playType} ${playText}`;
  if (/\btouchdown\b|\bfor a td\b/i.test(lastPlayDescription)) return 'TD';
  if (/\b(?:field goal|fg)\b.*\b(?:good|made)\b/i.test(lastPlayDescription)) return 'FG';
  if (/timeout/i.test(lastPlayDescription)) return 'Timeout';
  if (/kickoff/i.test(lastPlayDescription)) return 'Kickoff';
  return 'Between plays';
};

const FootballGameTile = (props) => {
  const { game } = props;

  const renderAdditionalInfo = (game) => {
    const situation = game.situation;
    const isHalftime = /halftime/i.test(game.status?.type ?? '');
    if (!situation && !isHalftime) {
      debug('No situation data for game:', game.id);
      return null;
    }

    if (isHalftime) {
      return (
        <div className="football-info compact">
          <div className="compact-row">
            <div className="compact-status" role="status">Halftime</div>
          </div>
          <div className="compact-row">
            <div className="field-display compact-field">
              <div className="field-line compact-line" />
            </div>
          </div>
        </div>
      );
    }

    const down = situation.down ?? null;
    const distance = situation.distance ?? null;
    const numericDown = Number(down);
    const numericDistance = Number(distance);
    const numericYardLine = Number(situation.yardLine);
    const hasValidSituation = Number.isInteger(numericDown) && numericDown >= 1 && numericDown <= 4 &&
      distance != null && Number.isFinite(numericDistance) && numericDistance >= 0 &&
      situation.yardLine != null && Number.isFinite(numericYardLine) &&
      numericYardLine >= 0 && numericYardLine <= 100 &&
      (situation.fieldSide === 'own' || situation.fieldSide === 'opponent') &&
      (situation.possessionWhich === 'home' || situation.possessionWhich === 'away');
    const yardLine = hasValidSituation ? numericYardLine : null;
    const inOpponent = situation.fieldSide === 'opponent';
    const rawBallPercent = hasValidSituation
      ? getFootballFieldPosition(situation) ??
        (inOpponent ? 50 + (50 - yardLine) : yardLine)
      : null;
    const ballPercent = Number.isFinite(rawBallPercent)
      ? Math.min(100, Math.max(0, rawBallPercent))
      : null;
    const possession = situation.possessionWhich ?? null;

    const situationText = hasValidSituation
      ? situation.downDistanceText
        ? `${situation.downDistanceText}`
        : `${numericDown}${getDownSuffix(numericDown)} & ${numericDistance}`
      : getSituationLabel(situation, game.status);

    return (
      <div className="football-info compact">
        <div className="compact-row">
          <div className={hasValidSituation ? 'down-display' : 'compact-status'} role={hasValidSituation ? undefined : 'status'}>
            {situationText}
          </div>
        </div>
        <div className="compact-row">
          <div className="field-display compact-field">
            <div className="field-line compact-line">
              {hasValidSituation && possession && ballPercent !== null && (
                <div className="ball-marker compact-ball" style={{ left: `${ballPercent}%` }}>
                  <FootballIcon possession={possession} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <BaseGameTile
      {...props}
      renderAdditionalInfo={() => renderAdditionalInfo(game)}
    />
  );
};

export default FootballGameTile;
