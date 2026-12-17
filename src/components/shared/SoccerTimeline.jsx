import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import '../game-tiles/GameTiles.soccer.css';
import { roomBetween, shiftInside, visibleSpan } from '../../utils/popupPlacement';
import { getCardKind } from '../../utils/soccerCards';
import { CardIcon } from './CardIcon';

// The most a popup is allowed to grow (in its own ems) before the text wraps, whatever room there is.
const POPUP_MAX_WIDTH_EM = 28;

/**
 * Wraps the popup text to the room there is and moves the popup sideways so that all of it can be
 * seen: a long description would otherwise run off the tile, or off the pane that clips it, on
 * whichever side the marker is closest to.
 */
function useKeepInside(ref, content) {
  useLayoutEffect(() => {
    const popup = ref.current;
    if (!popup) return undefined;

    const place = () => {
      // Measure from where the stylesheet puts it: centred on its marker, as wide as the text wants.
      popup.style.maxWidth = '';
      popup.style.transform = '';
      const span = visibleSpan(popup);
      const room = roomBetween(span);
      if (room > 0) popup.style.maxWidth = `min(${POPUP_MAX_WIDTH_EM}em, ${room}px)`;
      const shift = shiftInside(popup.getBoundingClientRect(), span);
      if (shift !== 0) popup.style.transform = `translateX(calc(-50% + ${Math.round(shift)}px))`;
    };

    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [ref, content]);
}

function TimelinePopup({ event }) {
  const ref = useRef(null);
  useKeepInside(ref, `${event.minute}|${event.description}`);
  return (
    <div ref={ref} className="timeline-popup">
      <strong>{event.minute}</strong> {event.description}
    </div>
  );
}

export function getTimelinePosition(minuteStr, overTime) {
  if (!minuteStr) return 0;
  const overtimeMatch = minuteStr.match(/^(\d+)[+'']?(?:\+|')?(\d+)?/);
  if (!overtimeMatch) return 0;
  const base = parseInt(overtimeMatch[1], 10);
  const added = overtimeMatch[2] ? parseInt(overtimeMatch[2], 10) : 0;
  const min = base + added;
  const max = overTime === 'overtime' ? 120 : 90;
  return Math.min(100, Math.round((min / max) * 100));
}

export function SoccerTimeline({ timeline, homeTeam, awayTeam, overTime = 'regular' }) {
  const [activeEventIdx, setActiveEventIdx] = useState(null);

  const handleEventClick = useCallback((idx, e) => {
    e.stopPropagation();
    setActiveEventIdx(prev => prev === idx ? null : idx);
  }, []);

  useEffect(() => {
    if (activeEventIdx === null) return;
    const dismiss = () => setActiveEventIdx(null);
    document.addEventListener('click', dismiss);
    return () => document.removeEventListener('click', dismiss);
  }, [activeEventIdx]);

  const renderEvent = (event, idx) => {
    const isActive = activeEventIdx === idx;
    const text = (event.type?.text ?? '').toLowerCase();
    const isGoal = text.includes('goal') || text.includes('scored');
    // Only "yellow card" and "red card" events are cards, as before; a second yellow is told apart by its text.
    const card = text.includes('yellow card') || text.includes('red card')
      ? getCardKind(event.type, event.description)
      : null;
    const iconStyle = (isGoal && event.varCancelled) ? { opacity: 0.2 } : undefined;
    return (
      <span
        key={idx}
        className={`timeline-event timeline-${text.replace(/\s/g, '-')}`.trim()}
        style={{ left: `calc(${getTimelinePosition(event.minute, overTime)}% - 1em)` }}
        onClick={(e) => handleEventClick(idx, e)}
      >
        {isActive && <TimelinePopup event={event} />}
        {event.minute && <span className="timeline-minute">{event.minute}</span>}
        {isGoal && <span style={iconStyle}>⚽</span>}
        {card && <CardIcon kind={card} />}
        {text.includes('substitution') && '🔄'}
      </span>
    );
  };

  return (
    <div className="soccer-timeline-outer">
      <div className="soccer-timeline-content">
        <div className="soccer-timeline-row soccer-timeline-home">
          <div className="soccer-timeline-logos">
            {homeTeam?.logo && (
              <img src={homeTeam.logo} alt={homeTeam.name + ' logo'}
                className="soccer-timeline-logo home" width={16} height={16}
                loading="lazy" decoding="async" onError={e => { e.target.style.display = 'none'; }} />
            )}
          </div>
          {timeline.map((event, idx) => event.team === homeTeam?.id ? renderEvent(event, idx) : null)}
        </div>
        <div className="soccer-timeline-line" />
        <div className="soccer-timeline-row soccer-timeline-away">
          <div className="soccer-timeline-logos">
            {awayTeam?.logo && (
              <img src={awayTeam.logo} alt={awayTeam.name + ' logo'}
                className="soccer-timeline-logo away" width={16} height={16}
                loading="lazy" decoding="async" onError={e => { e.target.style.display = 'none'; }} />
            )}
          </div>
          {timeline.map((event, idx) => event.team === awayTeam?.id ? renderEvent(event, idx) : null)}
        </div>
      </div>
    </div>
  );
}
