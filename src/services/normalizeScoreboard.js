import { normalizeSituation } from './normalizeSituation';
import { normalizeStatus } from './normalizeStatus';
import { safeImageUrl } from '../utils/safeUrl';

const MAX_HEADLINE_LENGTH = 200;

const getEventHeadline = competition => {
  const note = Array.isArray(competition?.notes)
    ? competition.notes.find(item => item?.type === 'event' && typeof item.headline === 'string')
    : null;
  return note ? note.headline.slice(0, MAX_HEADLINE_LENGTH) : null;
};

const MAX_BROADCAST_LENGTH = 100;

const cleanBroadcast = value => {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, MAX_BROADCAST_LENGTH) : null;
};

/**
 * The national broadcaster(s) of a game, e.g. "ESPN+/NHL Net".
 * ESPN's legacy `broadcast` string holds them for most US games, but it is an empty string for
 * others (Bundesliga on Fandango or USA Network, say) whose channels are only listed in
 * `broadcasts: [{ market: 'national', names: [...] }]`, so fall back to that list.
 * Local (home/away market) channels are not shown, as before.
 */
const getBroadcast = competition => {
  const legacy = cleanBroadcast(competition?.broadcast);
  if (legacy) return legacy;

  const broadcasts = Array.isArray(competition?.broadcasts) ? competition.broadcasts : [];
  const names = broadcasts
    .filter(entry => entry?.market === 'national' && Array.isArray(entry.names))
    .flatMap(entry => entry.names.map(cleanBroadcast));
  const unique = [...new Set(names.filter(Boolean))];
  return unique.length ? unique.join('/').slice(0, MAX_BROADCAST_LENGTH) : null;
};

/**
 * Convert an ESPN scoreboard response into the app's game model.
 */
export const normalizeScoreboard = (data, league) => {
  if (!Array.isArray(data?.events)) {
    throw new Error(`Invalid scoreboard response for ${league}: missing events array`);
  }

  const snapshotFetchedAt = Date.now();

  return data.events.map(event => {
    let competition = null;
    let competitors = null;

    try {
      competition = event.competitions?.[0] || null;
      competitors = competition?.competitors || [];
      const homeTeam = competitors.find(comp => comp.homeAway === 'home');
      const awayTeam = competitors.find(comp => comp.homeAway === 'away');

      const getRecord = competitor => {
        const records = competitor.records ?? competitor.record;
        if (!Array.isArray(records) || !records.length) return null;
        return (
          records.find(record => record.type === 'total') ??
          records.find(record => record.type === 'overall') ??
          records[0]
        )?.summary ?? null;
      };

      if (!homeTeam || !awayTeam) {
        console.warn(`Missing team data for event ${event.id}:`, {
          eventId: event.id,
          competitors: competitors.length || 0,
          homeTeam: !!homeTeam,
          awayTeam: !!awayTeam,
          league
        });
        return null;
      }

      const situation = competition?.situation || {};
      const seriesData = competition?.series || null;
      let series = null;
      if (seriesData) {
        const homeSeriesComp = seriesData.competitors?.find(item => item.id === homeTeam.id);
        const awaySeriesComp = seriesData.competitors?.find(item => item.id === awayTeam.id);
        series = {
          // MLB sends series.summary; MLS only describes the series in competition.notes.
          summary: seriesData.summary
            || competition?.notes?.find(note => note?.type === 'event' && note.text)?.text
            || competition?.notes?.find(note => note?.text)?.text
            || null,
          totalCompetitions: seriesData.totalCompetitions || null,
          completed: seriesData.completed === true,
          homeWins: homeSeriesComp?.wins ?? null,
          awayWins: awaySeriesComp?.wins ?? null,
        };
      }

      return {
        id: event.id,
        league: league.toUpperCase(),
        snapshotFetchedAt,
        seasonYear: data.leagues?.[0]?.season?.year ?? event.season?.year ?? null,
        seasonType: event.season
          ? {
              type: event.season.type,
              slug: event.season.slug,
              // ESPN reports every NCAAF postseason game as season type 3; only the event note
              // ("Pop-Tarts Bowl" vs "College Football Playoff Quarterfinal ...") tells them apart.
              headline: getEventHeadline(competition),
            }
          : null,
        status: normalizeStatus(competition?.status),
        broadcast: getBroadcast(competition),
        homeTeam: {
          id: homeTeam.id,
          name: homeTeam.team.displayName || homeTeam.team.name,
          abbreviation: homeTeam.team.abbreviation,
          ranking: homeTeam.curatedRank?.current ?? null,
          score: homeTeam.score || '0',
          logo: safeImageUrl(homeTeam.team.logo),
          winner: homeTeam.winner ?? false,
          shootoutScore: homeTeam.shootoutScore ?? null,
          hits: homeTeam.hits ?? null,
          errors: homeTeam.errors ?? null,
          record: getRecord(homeTeam)
        },
        awayTeam: {
          id: awayTeam.id,
          name: awayTeam.team.displayName || awayTeam.team.name,
          abbreviation: awayTeam.team.abbreviation,
          ranking: awayTeam.curatedRank?.current ?? null,
          score: awayTeam.score || '0',
          logo: safeImageUrl(awayTeam.team.logo),
          winner: awayTeam.winner ?? false,
          shootoutScore: awayTeam.shootoutScore ?? null,
          hits: awayTeam.hits ?? null,
          errors: awayTeam.errors ?? null,
          record: getRecord(awayTeam)
        },
        situation: normalizeSituation(league, situation, competition, homeTeam, awayTeam),
        linescores: (() => {
          const homeLinescores = homeTeam.linescores?.map(line => line.value ?? '-') ?? [];
          const awayLinescores = awayTeam.linescores?.map(line => line.value ?? '-') ?? [];
          return (homeLinescores.length > 0 || awayLinescores.length > 0)
            ? { home: homeLinescores, away: awayLinescores }
            : null;
        })(),
        date: new Date(event.date),
        venue: competition?.venue?.fullName || 'TBD',
        ...(typeof competition?.venue?.indoor === 'boolean'
          ? { indoor: competition.venue.indoor }
          : {}),
        finishedAt: competition?.status?.type?.completed ? new Date() : null,
        series
      };
    } catch (error) {
      console.warn(`Failed to parse game data for event ${event?.id || 'unknown'}:`, {
        eventId: event?.id || null,
        league,
        error: error.message,
        hasCompetition: !!competition,
        hasCompetitors: Array.isArray(competitors) ? competitors.length : 0
      });
      return null;
    }
  }).filter(Boolean);
};
