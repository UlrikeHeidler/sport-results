import { useCallback, useMemo } from 'react';
import { SPORT_GROUPS, LEAGUE_INFO, RANKED_GAME_FILTERS } from '../config/constants';

const SPORT_EMOJI = {
  Football:   '🏈',
  Hockey:     '🏒',
  Baseball:   '⚾',
  Soccer:     '⚽',
  Basketball: '🏀',
};

const LeagueSelector = ({
  selectedLeagues,
  onLeagueToggle,
  onSelectLeagues,
  availableLeagues,
  rankedOnlyFilters = {},
  onRankedOnlyFilterChange
}) => {
  const selectedSet = useMemo(() => new Set(selectedLeagues), [selectedLeagues]);

  const groups = SPORT_GROUPS
    .map(group => ({ ...group, leagues: group.leagues.filter(l => availableLeagues.includes(l)) }))
    .filter(group => group.leagues.length > 0);

  const toggleSportGroup = useCallback((groupLeagues) => {
    const available = groupLeagues.filter(l => availableLeagues.includes(l));
    const allSelected = available.every(l => selectedSet.has(l));
    const newLeagues = allSelected
      ? selectedLeagues.filter(l => !available.includes(l))
      : [...new Set([...selectedLeagues, ...available])];
    onSelectLeagues(newLeagues);
  }, [availableLeagues, selectedLeagues, selectedSet, onSelectLeagues]);

  const toggleAll = useCallback((selectAll) => {
    onSelectLeagues(selectAll ? [...availableLeagues] : []);
  }, [availableLeagues, onSelectLeagues]);

  const totalSelected = selectedLeagues.length;
  const totalAvailable = availableLeagues.length;

  return (
    <div className="league-selector">
      <div className="league-selector-header">
        <span className="league-selector-count">{totalSelected} / {totalAvailable} leagues</span>
        <button
          className="league-selector-ctrl"
          onClick={() => toggleAll(true)}
          disabled={totalSelected === totalAvailable}
        >
          All
        </button>
        <button
          className="league-selector-ctrl"
          onClick={() => toggleAll(false)}
          disabled={totalSelected === 0}
        >
          None
        </button>
      </div>

      {groups.map(group => {
        const groupName = group.label ?? group.sport;
        const selectedCount = group.leagues.filter(l => selectedSet.has(l)).length;
        const allSelected = selectedCount === group.leagues.length;
        const someSelected = selectedCount > 0 && !allSelected;
        const collegeFootballLeagues = group.leagues.filter(league =>
          league === 'fbs' || league === 'fcs'
        );
        const firstCollegeFootballLeague = collegeFootballLeagues[0];

        return (
          <div key={groupName} className="sport-group">
            <button
              className={`sport-header${allSelected ? ' all-selected' : someSelected ? ' some-selected' : ''}`}
              onClick={() => toggleSportGroup(group.leagues)}
              title={`Toggle all ${groupName} leagues`}
            >
              <span className="sport-emoji">{SPORT_EMOJI[group.sport] ?? '🏆'}</span>
              <span className="sport-name">{groupName}</span>
              <span className="sport-count">{selectedCount}/{group.leagues.length}</span>
            </button>
            <div className="league-chips">
              {group.leagues.filter(league =>
                !collegeFootballLeagues.includes(league) || league === firstCollegeFootballLeague
              ).map(league => {
                const info = LEAGUE_INFO[league];
                const isCollegeFootballGroup = collegeFootballLeagues.includes(league);
                const filterKey = isCollegeFootballGroup
                  ? 'collegeFootball'
                  : league === 'ncaam' || league === 'ncaaw'
                    ? league
                    : null;
                const filter = filterKey ? RANKED_GAME_FILTERS[filterKey] : null;
                const isRelevantLeagueSelected = isCollegeFootballGroup
                  ? collegeFootballLeagues.some(collegeLeague => selectedSet.has(collegeLeague))
                  : selectedSet.has(league);
                const showFilter = filter && isRelevantLeagueSelected && onRankedOnlyFilterChange;
                const collegeFootballChips = isCollegeFootballGroup
                  ? collegeFootballLeagues.map(collegeLeague => {
                    const collegeInfo = LEAGUE_INFO[collegeLeague];
                    return (
                      <button
                        key={collegeLeague}
                        className={`league-chip${selectedSet.has(collegeLeague) ? ' active' : ''}`}
                        onClick={() => onLeagueToggle(collegeLeague)}
                        title={collegeInfo?.fullName}
                      >
                        {collegeInfo?.name ?? collegeLeague.toUpperCase()}
                      </button>
                    );
                  })
                  : null;

                return (
                  <div key={league} className={showFilter ? 'league-filter-group' : undefined}>
                    {isCollegeFootballGroup ? collegeFootballChips : (
                      <button
                        className={`league-chip${selectedSet.has(league) ? ' active' : ''}`}
                        onClick={() => onLeagueToggle(league)}
                        title={info?.fullName}
                      >
                        {info?.name ?? league.toUpperCase()}
                      </button>
                    )}
                    {showFilter && (
                      <label className="ranked-filter-toggle">
                        <input
                          type="checkbox"
                          checked={Boolean(rankedOnlyFilters[filterKey])}
                          onChange={event => onRankedOnlyFilterChange(filterKey, event.target.checked)}
                          aria-label={filter.label}
                        />
                        <span>T25</span>
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {selectedLeagues.length === 0 && (
        <p className="no-selection">Select at least one league to view games</p>
      )}
    </div>
  );
};

export default LeagueSelector;
