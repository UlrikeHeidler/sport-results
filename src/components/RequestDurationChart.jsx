import React, { useMemo, useState } from 'react';

const CHART_WIDTH = 760;
const CHART_HEIGHT = 280;
const PADDING = { top: 24, right: 20, bottom: 42, left: 62 };
const MAX_SAMPLES = 60;

const formatDuration = durationMs =>
  durationMs < 1000 ? `${Math.round(durationMs)} ms` : `${(durationMs / 1000).toFixed(1)} s`;

const formatTime = timestamp =>
  new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

export default function RequestDurationChart({ samples = [] }) {
  const [selectedLeague, setSelectedLeague] = useState('all');
  const leagues = useMemo(
    () => [...new Set(samples.map(sample => sample.league))].sort(),
    [samples]
  );
  const visibleSamples = useMemo(() => {
    const filtered = samples
      .filter(sample => sample.status !== 'cancelled')
      .filter(sample => selectedLeague === 'all' || sample.league === selectedLeague)
      .sort((a, b) => a.startedAt - b.startedAt)
      .slice(-MAX_SAMPLES);
    return filtered;
  }, [samples, selectedLeague]);

  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;
  const maxDuration = Math.max(1000, ...visibleSamples.map(sample => sample.durationMs));
  const durationStep = Math.max(250, Math.ceil(maxDuration / 4 / 250) * 250);
  const durationMax = durationStep * 4;
  const maxGames = Math.max(1, ...visibleSamples.map(sample => sample.gameCount || 0));
  const points = visibleSamples.map((sample, index) => {
    const x =
      visibleSamples.length === 1
        ? PADDING.left + plotWidth / 2
        : PADDING.left + (index / (visibleSamples.length - 1)) * plotWidth;
    const y = PADDING.top + plotHeight - (sample.durationMs / durationMax) * plotHeight;
    return { ...sample, x, y };
  });
  const successfulPoints = points.filter(point => point.status === 'success');
  const line = successfulPoints.map(point => `${point.x},${point.y}`).join(' ');

  return (
    <section className='request-duration-chart' aria-labelledby='request-duration-title'>
      <div className='request-duration-header'>
        <div>
          <h4 id='request-duration-title'>Refresh duration over time</h4>
          <p>Time to fetch and process both scoreboard dates for one league.</p>
        </div>
        <label>
          League
          <select
            aria-label='Filter refresh duration by league'
            value={selectedLeague}
            onChange={event => setSelectedLeague(event.target.value)}
          >
            <option value='all'>All leagues</option>
            {leagues.map(league => (
              <option key={league} value={league}>
                {league.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visibleSamples.length === 0 ? (
        <div className='request-chart-empty'>
          No completed refreshes yet. Measurements will appear after the next league update.
        </div>
      ) : (
        <>
          <div className='request-chart-legend'>
            <span>
              <i className='request-chart-line-key' /> Duration
            </span>
            <span>
              <i className='request-chart-game-key' /> Games returned
            </span>
            <span>
              <i className='request-chart-failure-key' /> Failed refresh
            </span>
          </div>
          <div className='request-chart-plot'>
            <svg
              className='request-chart-svg'
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              role='img'
              aria-label={`Refresh duration history for ${selectedLeague === 'all' ? 'all leagues' : selectedLeague.toUpperCase()}`}
            >
              {[0, 1, 2, 3, 4].map(tick => {
                const y = PADDING.top + plotHeight - (tick / 4) * plotHeight;
                return (
                  <g key={tick}>
                    <line
                      x1={PADDING.left}
                      x2={CHART_WIDTH - PADDING.right}
                      y1={y}
                      y2={y}
                      className='request-chart-grid'
                    />
                    <text
                      x={PADDING.left - 8}
                      y={y + 4}
                      textAnchor='end'
                      className='request-chart-axis'
                    >
                      {formatDuration(durationStep * tick)}
                    </text>
                  </g>
                );
              })}
              {points.length > 1 && (
                <polyline points={line} className='request-chart-duration-line' />
              )}
              {points.map((point, index) => {
                const barHeight =
                  point.status === 'success' ? (point.gameCount / maxGames) * 18 : 0;
                return (
                  <g key={`${point.league}-${point.startedAt}-${index}`}>
                    <title>
                      {`${point.league.toUpperCase()} · ${formatTime(point.startedAt)} · ${point.status} · ${formatDuration(point.durationMs)} · ${point.gameCount ?? '—'} games`}
                    </title>
                    {barHeight > 0 && (
                      <rect
                        x={point.x - 3}
                        y={CHART_HEIGHT - PADDING.bottom - barHeight}
                        width='6'
                        height={barHeight}
                        className='request-chart-game-bar'
                      />
                    )}
                    {point.status === 'failed' ? (
                      <path
                        d={`M ${point.x - 5} ${point.y - 5} L ${point.x + 5} ${point.y + 5} M ${point.x + 5} ${point.y - 5} L ${point.x - 5} ${point.y + 5}`}
                        className='request-chart-failure'
                      />
                    ) : (
                      <circle cx={point.x} cy={point.y} r='4' className='request-chart-point' />
                    )}
                  </g>
                );
              })}
              <text
                x={PADDING.left}
                y={CHART_HEIGHT - 12}
                textAnchor='start'
                className='request-chart-axis'
              >
                {points.length ? formatTime(points[0].startedAt) : ''}
              </text>
              <text
                x={CHART_WIDTH - PADDING.right}
                y={CHART_HEIGHT - 12}
                textAnchor='end'
                className='request-chart-axis'
              >
                {points.length ? formatTime(points[points.length - 1].startedAt) : ''}
              </text>
            </svg>
          </div>
          <p className='request-chart-footnote'>
            Showing the latest {MAX_SAMPLES} completed refreshes. Bars show the number of games
            returned; this is a rough activity indicator, not response size. Hover a point for its
            league, time, duration, and result.
          </p>
        </>
      )}
    </section>
  );
}
