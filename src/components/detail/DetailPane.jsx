import React, { useMemo, useEffect, useRef, useState } from 'react';
import GameTile from '../game-tiles/GameTileFactory';
import { useGameDetail } from '../../hooks/useGameDetail';
import {
  isGameOngoing,
  isGameScheduled,
  ESPN_STANDINGS_LEAGUES,
  DETAIL_CONTENT_LEAGUES,
} from '../../config/constants';
import EspnStandingsPopup from '../shared/EspnStandingsPopup';
import TeamSchedulePopup from '../shared/TeamSchedulePopup';
import { getScheduleLeagues } from '../../services/teamSchedule';
import { getLeagueColors } from '../../services/gameUtils';
import SeasonPhaseBadges from '../shared/SeasonPhaseBadges';
import FootballDetailContent from './content/FootballDetailContent';
import BaseballDetailContent from './content/BaseballDetailContent';
import HockeyDetailContent from './content/HockeyDetailContent';
import BasketballDetailContent from './content/BasketballDetailContent';
import SoccerDetailContent from './content/SoccerDetailContent';
import PregameContext from './PregameContext';
import { getFootballTimeoutTotal, getFootballTimeoutsRemaining } from '../../utils/footballTimeouts';
import { getBasketballTimeoutCounts } from '../../utils/basketballTimeouts';
import { getGameHeaderConditions } from '../../utils/gameConditions';
import './DetailPane.css';

const hasDetailContent = (sport, league) => DETAIL_CONTENT_LEAGUES[sport].includes(league);

function DetailContent({ game, data, loading, error }) {
  if (loading && !data) {
    return <div className="detail-loading"><span>⏳</span> Loading detail stats…</div>;
  }
  if (error) {
    return <div className="detail-error">Could not load detail stats ({error})</div>;
  }
  if (!data) return null;

  const league = (game.league || '').toLowerCase();

  //console.log('DetailContent', { league, data });

  if (hasDetailContent('Football', league)) return <FootballDetailContent data={data} game={game} />;
  if (hasDetailContent('Baseball', league)) return <BaseballDetailContent data={data} game={game} />;
  if (hasDetailContent('Hockey', league)) return <HockeyDetailContent data={data} game={game} />;
  if (hasDetailContent('Basketball', league)) return <BasketballDetailContent data={data} game={game} />;
  if (hasDetailContent('Soccer', league)) return <SoccerDetailContent data={data} game={game} />;

  return <div className="detail-error">No detail view available for {league.toUpperCase()}</div>;
}

function getOverallRecord(competitors, homeAway) {
  const comp = competitors?.find(c => c.homeAway === homeAway);
  return comp?.record?.find(r => r.type === 'total')?.summary ?? null;
}

const DetailPane = ({
  game,
  colorCoding,
  isPinned,
  onTogglePin,
  isFavorite = false,
  onClose,
  refreshInterval = 30,
  onRecordsUpdate,
}) => {
  const [showStandings, setShowStandings] = useState(false);
  const [scheduleTeam, setScheduleTeam] = useState(null);
  // For baseball: re-fetch whenever the at-bat situation changes
  const refreshKey = useMemo(() => {
    if (!isGameOngoing(game.status)) return null;
    const s = game.situation;
    if (!s) return null;
    return `${s.currentBatter?.id}-${s.outs}-${s.inning}-${s.isTopInning}-${s.balls}-${s.strikes}`;
  }, [game.status, game.situation]);

  const { data, displayGame, loading, error } = useGameDetail(game, refreshKey, refreshInterval);
  const synchronizedGame = displayGame ?? game;
  const leagueLabel = (game.league || '').toUpperCase();
  const leagueColors = getLeagueColors(synchronizedGame.league || game.league);
  const headerConditions = getGameHeaderConditions(synchronizedGame, data?.gameInfo);

  const competitors = data?.header?.competitions?.[0]?.competitors ?? [];
  const homeRecord = competitors.length ? getOverallRecord(competitors, 'home') : null;
  const awayRecord = competitors.length ? getOverallRecord(competitors, 'away') : null;
  const league = (synchronizedGame.league || '').toLowerCase();
  const standingsEnabled = Object.hasOwn(ESPN_STANDINGS_LEAGUES, league);
  const scheduleSupported = getScheduleLeagues(league).length > 0;
  const footballTimeouts = hasDetailContent('Football', league)
    ? getFootballTimeoutsRemaining(data, synchronizedGame)
    : null;
  const footballTimeoutTotal = getFootballTimeoutTotal(
    league,
    data?.header?.competitions?.[0]?.status?.period ?? synchronizedGame.status?.period ?? 0,
  );
  const timeoutCounts = hasDetailContent('Football', league)
    ? footballTimeouts && {
        home: { remaining: footballTimeouts.home, total: footballTimeoutTotal },
        away: { remaining: footballTimeouts.away, total: footballTimeoutTotal },
      }
    : hasDetailContent('Basketball', league)
      ? getBasketballTimeoutCounts(data, synchronizedGame)
      : null;
  const gameWithRecords = {
    ...synchronizedGame,
    homeTeam: {
      ...synchronizedGame.homeTeam,
      ...(homeRecord ? { record: homeRecord } : {}),
      ...(timeoutCounts ? {
        timeoutsRemaining: timeoutCounts.home.remaining,
        timeoutTotal: timeoutCounts.home.total,
      } : {})
    },
    awayTeam: {
      ...synchronizedGame.awayTeam,
      ...(awayRecord ? { record: awayRecord } : {}),
      ...(timeoutCounts ? {
        timeoutsRemaining: timeoutCounts.away.remaining,
        timeoutTotal: timeoutCounts.away.total,
      } : {})
    }
  };
  const detailState = data?.header?.competitions?.[0]?.status?.type?.state;
  const isPregame = detailState ? detailState === 'pre' : isGameScheduled(synchronizedGame.status);
  const seasonTeams = isPregame ? data?.boxscore?.teams : null;

  const reportedRef = useRef(false);
  useEffect(() => {
    if (onRecordsUpdate && homeRecord && awayRecord && !reportedRef.current) {
      reportedRef.current = true;
      onRecordsUpdate(homeRecord, awayRecord);
    }
  }, [homeRecord, awayRecord, onRecordsUpdate]);

  return (
    <div className="detail-pane">
      <div className="detail-pane-header">
        <span className="detail-pane-label">
          {/* Same connected group as on the tile: the league pill and its badges touch each other. */}
          <span className="league-pills">
            {leagueLabel && (standingsEnabled ? (
              <button
                type="button"
                className="detail-pane-league detail-pane-league--interactive league-badge--interactive"
                style={colorCoding ? { backgroundColor: leagueColors.primary, color: 'white' } : undefined}
                title={`View ${leagueLabel} standings`}
                aria-label={`View ${leagueLabel} standings`}
                aria-haspopup="dialog"
                onClick={() => setShowStandings(true)}
              >
                {leagueLabel}
              </button>
            ) : (
              <span
                className="detail-pane-league"
                style={colorCoding ? { backgroundColor: leagueColors.primary, color: 'white' } : undefined}
              >
                {leagueLabel}
              </span>
            ))}
            <SeasonPhaseBadges game={synchronizedGame} color={leagueColors.primary} />
          </span>
          Detail View
        </span>
        <div className="detail-pane-meta">
          {[
            synchronizedGame.broadcast && (
              <span className="detail-pane-broadcast" title={`Broadcast: ${synchronizedGame.broadcast}`} key="broadcast">
                {synchronizedGame.broadcast}
              </span>
            ),
            headerConditions?.location && (
              <span
                className="detail-pane-location"
                title={headerConditions.venueName || headerConditions.location}
                key="location"
              >
                {headerConditions.location}
              </span>
            ),
            headerConditions && (headerConditions.icon || headerConditions.weatherText) && (
              <span className="detail-pane-weather" key="weather">
                {headerConditions.icon && (
                  <span
                    className="detail-pane-weather-icon"
                    role="img"
                    aria-label={`Outdoor weather: ${headerConditions.weatherText || 'conditions unavailable'}`}
                  >
                    {headerConditions.icon}
                  </span>
                )}
                {headerConditions.weatherText && (
                  <span className="detail-pane-weather-text">{headerConditions.weatherText}</span>
                )}
              </span>
            ),
          ].filter(Boolean).map((item, index, items) => (
            <React.Fragment key={item.key}>
              {index > 0 && <span className="detail-pane-meta-separator" aria-hidden="true">•</span>}
              {item}
            </React.Fragment>
          ))}
        </div>
        <button
          className="detail-pane-close"
          onClick={onClose}
          title="Close detail view"
          aria-label="Close detail view"
        >
          ✕
        </button>
      </div>

      <div className="detail-tile-wrapper">
        <GameTile
          game={gameWithRecords}
          index={0}
          colorCoding={colorCoding}
          isDragDisabled={true}
          isPinned={isPinned}
          onTogglePin={onTogglePin}
          isFavorite={isFavorite}
          isInDetailMode={true}
          onTeamClick={scheduleSupported ? setScheduleTeam : undefined}
        />
      </div>

      {isPregame && (
        <PregameContext game={gameWithRecords} seasonTeams={seasonTeams} />
      )}

      <div className="detail-content">
        <DetailContent game={synchronizedGame} data={data} loading={loading} error={error} />
      </div>

      {scheduleTeam && (
        <TeamSchedulePopup
          team={scheduleTeam}
          league={league}
          colorCoding={colorCoding}
          onClose={() => setScheduleTeam(null)}
        />
      )}

      {standingsEnabled && showStandings && (
        <EspnStandingsPopup game={synchronizedGame} onClose={() => setShowStandings(false)} />
      )}
    </div>
  );
};

export default DetailPane;
