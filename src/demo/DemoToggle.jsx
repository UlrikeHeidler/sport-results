import './demo.css';
import { isDemoSearch } from './demoMode';
import { buildDemoUrl } from './demoUrl';

/**
 * Header switch for demo mode (development only, wide screens only; see demo.css). Demo mode is
 * decided when the page loads, so switching reloads the page with `?demo=true` added or removed.
 */
export default function DemoToggle({ navigate = url => location.assign(url) }) {
  const enabled = isDemoSearch(location.search);
  return (
    <button
      type="button"
      className={`demo-toggle${enabled ? ' demo-toggle-on' : ''}`}
      role="switch"
      aria-checked={enabled}
      title={enabled ? 'Demo mode is on: click to use live data' : 'Demo mode is off: click to replay a recorded game'}
      onClick={event => {
        event.stopPropagation();
        navigate(buildDemoUrl(location.href, { enabled: !enabled }));
      }}
    >
      <span className="demo-toggle-track"><span className="demo-toggle-thumb" /></span>
      <span className="demo-toggle-label">Demo</span>
    </button>
  );
}
