import { useEffect, useState } from 'react';
import { MAX_SPEED, MIN_SPEED, SPEED_PRESETS, parseSpeed } from './demoMode';
import { buildDemoUrl } from './demoUrl';
import { seekDemo } from './playback';
import { ALL_ADAPTERS } from './adapters';
import { demoServer } from './demoServer';
import { useDemoTick } from './useDemoTick';

function JumpSelect({ label, options, onJump }) {
  return (
    <label className="demo-field">
      <span>{label}</span>
      <select
        value=""
        onChange={event => {
          // The "Jump to…" placeholder has the value "" (which Number() would turn into entry 0).
          if (event.target.value === '') return;
          const target = options[Number(event.target.value)];
          if (target) onJump(target.ms);
        }}
      >
        <option value="">Jump to…</option>
        {options.map((option, index) => <option key={`${option.ms}-${index}`} value={index}>{option.label}</option>)}
      </select>
    </label>
  );
}

/**
 * Popup with every demo control, as an alternative to the `?demo=true&speed=...&games=...` URL.
 * Which games exist, and what can be jumped to in each, comes from the game adapters.
 */
export default function DemoSettings({
  demo = demoServer,
  allAdapters = ALL_ADAPTERS,
  activeId = demo.adapters[0].id,
  onSelectGame = () => {},
  onClose,
  navigate = url => location.assign(url),
}) {
  useDemoTick(demo);
  const [customSpeed, setCustomSpeed] = useState(String(demo.getSpeed()));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const adapter = demo.getAdapter(activeId) ?? demo.adapters[0];
  const clock = demo.getClock(adapter.id);
  const speed = demo.getSpeed();
  const runningIds = demo.adapters.map(item => item.id);

  const commitSpeed = raw => {
    const next = parseSpeed(String(raw), speed);
    demo.setSpeed(next);
    setCustomSpeed(String(next));
  };
  const shareUrl = buildDemoUrl(location.href, { enabled: true, speed, games: runningIds });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the URL stays selectable in the field.
    }
  };
  // Changing which games run needs a fresh page load, because the app's leagues are set at startup.
  const toggleGame = (id, on) => {
    const next = on ? [...runningIds, id] : runningIds.filter(item => item !== id);
    if (next.length === 0) return;
    navigate(buildDemoUrl(location.href, { enabled: true, speed, games: next }));
  };

  return (
    <div className="demo-popup" role="dialog" aria-modal="false" aria-label="Demo settings">
      <div className="demo-popup-head">
        <strong>Demo settings</strong>
        <button type="button" className="demo-btn" onClick={onClose} aria-label="Close demo settings">✕</button>
      </div>

      <section>
        <h3>Games</h3>
        <div className="demo-row" role="group" aria-label="Games to replay">
          {allAdapters.map(item => (
            <label key={item.id} className="demo-check">
              <input
                type="checkbox"
                checked={runningIds.includes(item.id)}
                disabled={runningIds.length === 1 && runningIds.includes(item.id)}
                onChange={event => toggleGame(item.id, event.target.checked)}
              />
              {`${item.label} · ${item.name}`}
            </label>
          ))}
        </div>
      </section>

      <section>
        <h3>Playback (all games)</h3>
        <div className="demo-row">
          <button type="button" className="demo-btn" onClick={() => (demo.isPaused() ? demo.resume() : demo.pause())}>
            {demo.isPaused() ? '▶ Play' : '⏸ Pause'}
          </button>
          <button type="button" className="demo-btn" onClick={() => demo.adapters.forEach(item => seekDemo(demo.getClock(item.id), -item.pregameMs))}>
            ⏮ Restart all
          </button>
        </div>
        <div className="demo-row" role="group" aria-label="Speed presets">
          {SPEED_PRESETS.map(preset => (
            <button key={preset} type="button" aria-pressed={speed === preset}
              className={`demo-btn${speed === preset ? ' demo-btn-active' : ''}`}
              onClick={() => commitSpeed(preset)}>{`${preset}×`}</button>
          ))}
        </div>
        <label className="demo-field">
          <span>Custom speed ({MIN_SPEED}–{MAX_SPEED}×)</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Custom speed"
            value={customSpeed}
            onChange={event => setCustomSpeed(event.target.value)}
            onBlur={() => commitSpeed(customSpeed)}
            onKeyDown={event => { if (event.key === 'Enter') commitSpeed(customSpeed); }}
          />
        </label>
      </section>

      <section>
        <h3>Position{demo.adapters.length > 1 ? '' : ` · ${adapter.label}`}</h3>
        {demo.adapters.length > 1 && (
          <div className="demo-row" role="group" aria-label="Game to position">
            {demo.adapters.map(item => (
              <button key={item.id} type="button" aria-pressed={item.id === adapter.id}
                className="demo-btn" onClick={() => onSelectGame(item.id)}>{item.label}</button>
            ))}
          </div>
        )}
        <input
          type="range"
          aria-label="Game position"
          min={-adapter.pregameMs}
          max={adapter.endMs}
          step={1000}
          value={clock.getTime()}
          onChange={event => seekDemo(clock, Number(event.target.value))}
        />
        <JumpSelect label={adapter.markers.periodLabel ?? 'Period'} options={adapter.markers.periods}
          onJump={ms => seekDemo(clock, ms)} />
        {adapter.markers.groups.map(group => (
          <JumpSelect key={group.key} label={group.listLabel ?? group.label} options={group.items}
            onJump={ms => seekDemo(clock, ms)} />
        ))}
      </section>

      <section>
        <h3>Link for scripts and tests</h3>
        <div className="demo-row">
          <input type="text" readOnly aria-label="Demo URL" value={shareUrl} onFocus={event => event.target.select()} />
          <button type="button" className="demo-btn" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
      </section>

      <div className="demo-popup-foot">
        <button type="button" className="demo-btn" onClick={() => navigate(buildDemoUrl(location.href, { enabled: false }))}>
          Exit demo mode
        </button>
      </div>
    </div>
  );
}
