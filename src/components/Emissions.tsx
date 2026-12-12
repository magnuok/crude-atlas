import { EMISSION_COLOR, FLARE_COLOR } from '../config/colors';
import { countryName } from '../lib/countryNames';
import { fmt } from '../lib/format';
import { niceName } from '../lib/names.mjs';
import type { ViewSource, ViewStats } from '../types';

interface Props {
  view: ViewStats | null;
  /** a flaring site or emission source of the list (its position is known, so the map can fly there at once) */
  onPick: (s: ViewSource, kind: 'flare' | 'emission') => void;
  /** whether the two layers are on (they can be switched off in Layers) */
  flaring: boolean;
  emissions: boolean;
}

const bcm = (mcm: number) => (mcm >= 1000 ? `${fmt(mcm / 1000, 1)} bcm` : `${fmt(mcm, mcm < 10 ? 1 : 0)} million m³`);

/** Emissions lens: gas flared and greenhouse gases emitted in view, largest sources first. */
export default function Emissions({ view, onPick, flaring, emissions }: Props) {
  const place = !view ? 'Loading…' : view.zoom < 2.5 ? 'The world' : 'In view';
  const list = (items: ViewSource[], kind: 'flare' | 'emission', color: string, unit: (v: number) => string) => {
    const max = items[0]?.value ?? 1;
    return (
      <ol className="rank">
        {items.map((s) => (
          <li key={s.id} onClick={() => onPick(s, kind)} title={s.country ? countryName(s.country) : undefined}>
            <span className="rank-name">
              <i style={{ background: color }} />
              {niceName(s.name.replace(/^Flaring – /, ''))}
            </span>
            <span className="rank-bar"><span style={{ width: `${(s.value / max) * 100}%`, background: color }} /></span>
            <span className="rank-v">{unit(s.value)}</span>
          </li>
        ))}
      </ol>
    );
  };
  return (
    <div className="panel-body explore">
      <div className="kicker">Emissions{view?.focus ? ` · ${view.focus.name} only` : ''}</div>
      <h2>{place}</h2>
      <p className="small muted">
        Gas burnt off at oil fields and plants (flaring, seen by satellite), and the greenhouse gases of refineries and of
        whole producing basins (Climate TRACE estimates).
      </p>
      {view && (
        <div className="tiles">
          <div className="tile big">
            <div className="tile-v">{view.flaredTotal >= 1000 ? fmt(view.flaredTotal / 1000, 1) : fmt(view.flaredTotal, 0)}</div>
            <div className="tile-l">{view.flaredTotal >= 1000 ? 'bcm' : 'million m³'} gas flared, latest year</div>
          </div>
          <div className="tile">
            <div className="tile-v">{view.emittedTotal ? fmt(view.emittedTotal, view.emittedTotal < 10 ? 1 : 0) : '–'}</div>
            <div className="tile-l">Mt CO₂e emitted, latest year</div>
          </div>
        </div>
      )}
      {view && view.zoom < 4 && <p className="small muted">Zoomed out only the larger sources are counted; smaller ones come in as you zoom in.</p>}
      {view && flaring && view.flares.length > 0 && (
        <>
          <h3>Largest flaring sites here <span className="muted small">(latest year)</span></h3>
          {list(view.flares, 'flare', FLARE_COLOR, bcm)}
        </>
      )}
      {view && emissions && view.emitters.length > 0 && (
        <>
          <h3>Largest emitters here <span className="muted small">(Mt CO₂e, latest year)</span></h3>
          {list(view.emitters, 'emission', EMISSION_COLOR, (v) => fmt(v, v < 10 ? 1 : 0))}
        </>
      )}
      {view && !view.flares.length && !view.emitters.length && (
        <p className="muted">No flaring or emission sources in this part of the map.</p>
      )}
    </div>
  );
}
