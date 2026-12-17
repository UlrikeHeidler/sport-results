import { useState, useCallback, useEffect } from 'react';
import BaseGameTile from './BaseGameTile';
import { formatScore } from '../../utils/gameHelpers';
import { useSoccerTimeline } from '../../hooks/useSoccerTimeline';
import { SoccerTimeline } from '../shared/SoccerTimeline';
import { CardIcon } from '../shared/CardIcon';
import { CARD_TEXT, getCardKind } from '../../utils/soccerCards';
import './GameTiles.soccer.css';
import { isGameOngoing } from '../../services/gameUtils';
import { OPENLIGADB_LEAGUES, OPENLIGADB_SHOWSCORRER_LEAGUES } from '../../config/constants';

// What a timeline event is in the scorer list: a goal, a card kind, or null when it should not appear
function getEventKind(event) {
  const t = (event?.type?.text ?? '').toLowerCase();
  if (t.includes('goal') || t.includes('scored')) return 'goal';
  return getCardKind(event?.type, event?.description);
}

// The same, as plain text for the popup, which is built as a string
const kindText = kind => (kind === 'goal' ? '⚽' : CARD_TEXT[kind]);

function EventIcon({ kind }) {
  return kind === 'goal' ? '⚽' : <CardIcon kind={kind} />;
}

// Strip common ESPN verb prefixes so we show only the player name
function cleanDescription(desc) {
  if (!desc) return '';
  return desc
    .replace(/^goal[!]?\s*(scored\s+)?by\s+/i, '')
    .replace(/^goal[!]?\s*[-:]\s*/i, '')
    .replace(/^goal[!]\s*/i, '')
    .replace(/^goal\s+/i, '')
    .replace(/^(yellow|red)\s+card\s+(shown\s+to\s+|for\s+)?/i, '')
    // Strip leading score summary like "Brazil 1, Japan 1. " before the actual description
    .replace(/^[^,\n]+\s\d+,\s*[^.\n]+\s\d+\.\s+/, '')
    .trim();
}

const SoccerGameTile = (props) => {
  const { game } = props;
  const snapshotKey = game.snapshotFetchedAt ?? JSON.stringify([
    game.status,
    game.homeTeam?.score,
    game.awayTeam?.score,
    game.situation
  ]);
  const fetchedTimeline = useSoccerTimeline(game.league, game.id, snapshotKey);
  const isOpenLigaDbGame = OPENLIGADB_LEAGUES.includes(game.league.toLowerCase());
  const timeline = isOpenLigaDbGame ? game.goals ?? [] : fetchedTimeline;
  const [activeScorerKey, setActiveScorerKey] = useState(null);

  const handleScorerClick = useCallback((key, e) => {
    e.stopPropagation();
    setActiveScorerKey(prev => prev === key ? null : key);
  }, []);

  useEffect(() => {
    if (activeScorerKey === null) return;
    const dismiss = () => setActiveScorerKey(null);
    document.addEventListener('click', dismiss);
    return () => document.removeEventListener('click', dismiss);
  }, [activeScorerKey]);

  const overTime = game.status?.type?.includes("OVERTIME") ? 'overtime' : 'regular';

  const renderAdditionalInfo = () => {
    const { isInDetailMode } = props;

    if (
      isOpenLigaDbGame &&
      !OPENLIGADB_SHOWSCORRER_LEAGUES.includes(game.league.toLowerCase())
    ) return null;

    // Goals and cards only — no substitutions in the scorer list
    const scorerEvents = timeline.filter(e => getEventKind(e) !== null);
    const homeScorers = scorerEvents.filter(e => e.team === game.homeTeam?.id);
    const awayScorers = scorerEvents.filter(e => e.team === game.awayTeam?.id);

    const isFinished = !isGameOngoing(game.status);

    // In detail mode: nothing to show once the game is over (key events panel covers it)
    if (isInDetailMode && isFinished) return null;

    return (
      <div className="soccer-info">
        {/* Timeline — live games only */}
        {isGameOngoing(game.status) && (
          <SoccerTimeline
            timeline={timeline}
            homeTeam={game.homeTeam}
            awayTeam={game.awayTeam}
            overTime={overTime}
          />
        )}

        {/* Scorer list — finished games, tile mode only */}
        {(homeScorers.length > 0 || awayScorers.length > 0) && isFinished && !isInDetailMode && (
          <div className="soccer-scorers">
            <div className="scorer-col scorer-col--away">
              {awayScorers.map((e, i) => {
                const key = `away-${i}`;
                const kind = getEventKind(e);
                const full = `${kindText(kind)} ${cleanDescription(e.description)}${e.minute ? ` ${e.minute}` : ''}`;
                return (
                  <span key={key} className="scorer-entry" onClick={(ev) => handleScorerClick(key, ev)}>
                    {activeScorerKey === key && <div className="scorer-popup">{full}</div>}
                    <span className="scorer-entry-text"><EventIcon kind={kind} />{e.minute && <> {e.minute}</>} {cleanDescription(e.description)}</span>
                  </span>
                );
              })}
            </div>
            <div className="scorer-col scorer-col--home">
              {homeScorers.map((e, i) => {
                const key = `home-${i}`;
                const kind = getEventKind(e);
                const full = `${kindText(kind)} ${cleanDescription(e.description)}${e.minute ? ` ${e.minute}` : ''}`;
                return (
                  <span key={key} className="scorer-entry" onClick={(ev) => handleScorerClick(key, ev)}>
                    {activeScorerKey === key && <div className="scorer-popup">{full}</div>}
                    <span className="scorer-entry-text"><EventIcon kind={kind} />{e.minute && <> {e.minute}</>} {cleanDescription(e.description)}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Customize score display for soccer (add penalty shootout if needed)
  const isPenaltyShootout = game.status?.type === 'STATUS_FINAL_PEN' ||
    game.status?.type === 'STATUS_PENALTIES' ||
    game.status?.type === 'STATUS_SHOOTOUT';
  const renderScore = (team, isHome) => {
    return (
      <div className="soccer-score">
        <div className="team-score">
          {formatScore(team, game.status)}
        </div>
        {isPenaltyShootout && team.shootoutScore != null && (
          <div className="penalties">
            ({team.shootoutScore})
          </div>
        )}
      </div>
    );
  };

  return (
    <BaseGameTile
      {...props}
      renderAdditionalInfo={renderAdditionalInfo}
      renderScore={renderScore}
    />
  );
}

export default SoccerGameTile;
