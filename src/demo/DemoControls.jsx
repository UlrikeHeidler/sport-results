import './demo.css';
import { useCallback, useState } from 'react';
import DemoSettings from './DemoSettings';
import { SPEED_PRESETS } from './demoMode';
import { useDemoTick } from './useDemoTick';
import { demoServer } from './demoServer';
import { seekDemo } from './playback';

/**
 * Dev-only playback bar for demo mode. It is built from what each game's adapter declares (its
 * status line and its jump lists), so a football, hockey or soccer game all get the same controls.
 * With several games running, tabs pick which one the jump buttons act on; play/pause and speed
 * are shared. The ⚙ button opens the full settings popup.
 */
export default function DemoControls({ demo = demoServer }) {
  const [activeId, setActiveId] = useState(demo.adapters[0].id);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  useDemoTick(demo);

  const adapter = demo.getAdapter(activeId) ?? demo.adapters[0];
  const clock = demo.getClock(adapter.id);
  const ms = clock.getTime();
  const [primary, secondary] = adapter.markers.groups;
  const times = group => (group?.items ?? []).map(item => item.ms);
  const nextAfter = group => times(group).find(time => time > ms + 1);
  const previousBefore = group => [...times(group)].reverse().find(time => time < ms - 1000);
  const speed = demo.getSpeed();

  const button = (label, onClick, { title, disabled, pressed } = {}) => (
    <button type="button" className="demo-btn" title={title} aria-label={title} aria-pressed={pressed}
      disabled={disabled} onClick={onClick}>{label}</button>
  );

  return (
    <div className="demo-bar" role="group" aria-label="Demo controls" data-testid="demo-controls">
      <span className="demo-badge">DEMO</span>
      {demo.adapters.length > 1 && (
        <span className="demo-tabs" role="group" aria-label="Demo games">
          {demo.adapters.map(item => (
            <button key={item.id} type="button" className="demo-btn" aria-pressed={item.id === adapter.id}
              onClick={() => setActiveId(item.id)}>{item.label}</button>
          ))}
        </span>
      )}
      <span title={`Recorded ${adapter.recordedAt}`}>{adapter.name}</span>
      <strong>{adapter.describe(ms)}</strong>
      {button('⏮', () => seekDemo(clock, -adapter.pregameMs), { title: 'Restart' })}
      {primary && button(`◀ ${primary.label}`, () => seekDemo(clock, previousBefore(primary) ?? -adapter.pregameMs),
        { title: `Previous ${primary.label.toLowerCase()}`, disabled: previousBefore(primary) === undefined })}
      {button(demo.isPaused() ? '▶' : '⏸', () => (demo.isPaused() ? demo.resume() : demo.pause()), { title: 'Play / pause' })}
      {primary && button(`${primary.label} ▶`, () => seekDemo(clock, nextAfter(primary)),
        { title: `Next ${primary.label.toLowerCase()}`, disabled: nextAfter(primary) === undefined })}
      {secondary && button(`${secondary.label} ▶`, () => seekDemo(clock, nextAfter(secondary)),
        { title: `Next ${secondary.label.toLowerCase()}`, disabled: nextAfter(secondary) === undefined })}
      <label>
        {'Speed '}
        <select value={SPEED_PRESETS.includes(speed) ? speed : ''} onChange={event => demo.setSpeed(Number(event.target.value))}>
          {!SPEED_PRESETS.includes(speed) && <option value="">{`${speed}×`}</option>}
          {SPEED_PRESETS.map(preset => <option key={preset} value={preset}>{`${preset}×`}</option>)}
        </select>
      </label>
      {button('⚙', () => setSettingsOpen(open => !open), { title: 'Demo settings', pressed: settingsOpen })}
      {settingsOpen && (
        <DemoSettings demo={demo} activeId={adapter.id} onSelectGame={setActiveId} onClose={closeSettings} />
      )}
    </div>
  );
}
