import { TOUR_STEP_MS, type TourStop } from '../lib/tourCore.mjs';
import { countryName } from '../lib/countryNames';
import { fmt } from '../lib/format';

interface Props {
  stop: TourStop;
  index: number;
  count: number;
  playing: boolean;
  onPrev: () => void;
  onNext: () => void;
  onPlay: () => void;
  onExit: () => void;
  /** a basin's stop: end the tour and open the basin's report */
  onReport?: () => void;
}

const kboed = (v: number) => (v >= 1000 ? `${fmt(v / 1000, 1)} Mboe/d` : `${fmt(v, 0)} kboe/d`);
const canFullscreen = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;

/** The Tour's caption and controls – everything else is hidden while the map flies from basin to basin. */
export default function Tour({ stop, index, count, playing, onPrev, onNext, onPlay, onExit, onReport }: Props) {
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };
  const countries = stop.countries.slice(0, 3).map((c) => countryName(c)).join(', ');
  return (
    <>
      <div className="tour-caption" role="status" aria-live="polite">
        <div className="tour-kicker">{stop.world ? 'Crude Atlas · Tour' : `The world's oil & gas · ${index} / ${count - 1}`}</div>
        <div className="tour-title">{stop.name}</div>
        <div className="tour-sub">
          {stop.world
            ? `${kboed(stop.kboed)} from ${fmt(stop.fields, 0)} fields in the major producing basins`
            : [kboed(stop.kboed), `${fmt(stop.fields, 0)} field${stop.fields === 1 ? '' : 's'}`, countries].filter(Boolean).join(' · ')}
        </div>
        {!stop.world && stop.top.length > 0 && <div className="tour-top">Largest: {stop.top.slice(0, 3).join(', ')}</div>}
        {onReport && <button className="tour-report link-btn small" onClick={onReport}>Basin report ›</button>}
        <div className="tour-progress" aria-hidden>
          {playing && <span key={index} style={{ animationDuration: `${TOUR_STEP_MS}ms` }} />}
        </div>
        <div className="tour-brand">
          <span className="tour-hint-desk">Crude Atlas · ← → step · Space pauses · Esc or a click on the map ends the tour</span>
          <span className="tour-hint-touch">Crude Atlas · tap the map to end the tour</span>
        </div>
      </div>
      <div className="tour-controls">
        <button onClick={onPrev} aria-label="Previous" title="Previous">‹</button>
        <button onClick={onPlay} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
        <button onClick={onNext} aria-label="Next" title="Next">›</button>
        {canFullscreen && <button onClick={fullscreen} title="Full screen" aria-label="Full screen">⛶<span className="tour-btn-label"> Full screen</span></button>}
        <button className="tour-exit" onClick={onExit} aria-label="End tour">✕<span className="tour-btn-label"> End tour</span></button>
      </div>
    </>
  );
}
