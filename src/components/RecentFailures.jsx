import React from 'react';

const MAX_FAILURES = 8;

const formatTime = timestamp =>
  new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

/**
 * The most recent failed league refreshes with what went wrong, so a failure can be traced to a
 * league and endpoint without opening the browser console.
 */
export default function RecentFailures({ samples = [] }) {
  const failures = samples
    .filter(sample => sample.status === 'failed')
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_FAILURES);

  return (
    <div className="recent-failures">
      <h4>Recent failed requests</h4>
      {failures.length === 0 ? (
        <p className="recent-failures-empty">No failed refreshes recorded.</p>
      ) : (
        <ul className="recent-failures-list">
          {failures.map(sample => {
            const { message, endpoint, status, reason } = sample.failure ?? {};
            return (
              <li key={`${sample.league}-${sample.startedAt}`} className="recent-failure">
                <div className="recent-failure-head">
                  <strong>{String(sample.league).toUpperCase()}</strong>
                  <span>{formatTime(sample.startedAt)}</span>
                </div>
                <div>
                  {message ?? 'Unknown error'}
                  {status ? ` (HTTP ${status})` : ''}
                  {reason ? ` – ${reason}` : ''}
                </div>
                {endpoint && <code className="recent-failure-endpoint">{endpoint}</code>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
