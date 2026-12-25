import { useState } from 'react';
import type { LayerState, Toggle } from '../types';
import type { CountryOption } from '../lib/countryNames';
import { msm3ToKboed } from '../lib/format';
import { LENSES, LENS_DEFAULTS, TOGGLES, changedCount, isOn, layerCount, setToggle } from '../../shared/lensCore.ts';
import { ZOOM_RUNGS } from '../map/layers';
import { VESSEL_CATEGORIES, VESSEL_HINTS, VESSEL_LABELS, ago, type AisStatus, type VesselsFile } from '../lib/ais';
import { shipIconUrl } from '../map/vessels';
import { oeRow } from '../../shared/placeCore.ts';
import ByInput from './ByInput';
import { hint } from '../lib/glossary.ts';

type Ais = { data: VesselsFile | null; status: AisStatus };

const ROWS: Record<Toggle, { label: string; hint?: string }> = {
  fields: { label: 'Fields & production' },
  discoveries: { label: 'Discoveries', hint: 'not yet developed' },
  facilities: { label: 'Facilities', hint: 'platforms, plants, terminals' },
  pipelines: { label: 'Pipelines' },
  wells: { label: 'Wells', hint: 'NO, UK, DK, Brazil, US Gulf' },
  licences: { label: 'Licences & blocks' },
  ships: { label: 'Ships', hint: 'live AIS' },
  flaring: { label: 'Gas flaring', hint: 'satellite' },
  emissions: { label: 'Greenhouse-gas emissions', hint: 'reported or estimated' },
  storage: { label: 'CO₂ storage' },
  countries: { label: 'Producers & consumers', hint: 'countries' },
  flows: { label: 'Trade flows', hint: 'exporter → importer' },
};
/** The zoom ladder (src/map/layers.ts ZOOM_RUNGS): a switch that is on but not drawn yet says so. */
const FROM_ZOOM: Partial<Record<Toggle, number>> = { pipelines: ZOOM_RUNGS.region, facilities: ZOOM_RUNGS.near, wells: ZOOM_RUNGS.closest, licences: ZOOM_RUNGS.closest };

/** Number of filters that hide something (shown as a badge on the Layers button). */
export function activeFilterCount(state: LayerState): number {
  return (state.minProductionKboed > 0 ? 1 : 0) + (state.minAreaKm2 > 0 ? 1 : 0) + (state.countries?.length ? 1 : 0) +
    ((state.hcFilter ?? 'all') !== 'all' ? 1 : 0) + (state.producingOnly ? 1 : 0) + (state.showInactive ? 1 : 0);
}

const LayersIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="M12 2 2 7l10 5 10-5-10-5z" /><path d="m2 17 10 5 10-5" /><path d="m2 12 10 5 10-5" />
  </svg>
);

interface Props {
  /** the stored layer state (lens + the user's changes) */
  state: LayerState;
  /** what the map draws (resolveLayers) */
  resolved: LayerState;
  onChange: (s: LayerState) => void;
  open: boolean;
  onToggle: () => void;
  /** phones: a sheet of its own from the bottom instead of the drop-down */
  inline: boolean;
  zoom: number | null;
  /** countries with production in the data (country filter) */
  countryOptions?: CountryOption[];
  /** live tanker data (AIS) */
  ais?: Ais;
  /** features per layer in the data (tile index) */
  counts?: Record<string, number>;
}

/**
 * Floating "Layers" button top-right. On desktop it drops down a panel; on phones it opens a sheet of its own
 * over the tabs and the info panel, the map still visible above it.
 */
export default function LayerControl({ state, resolved, onChange, open, onToggle, inline, zoom, countryOptions, ais, counts }: Props) {
  const changed = changedCount(state.lens, state.extra) + activeFilterCount(state);
  const panel = <LayersPanel state={state} resolved={resolved} onChange={onChange} zoom={zoom} countryOptions={countryOptions} ais={ais} counts={counts} />;
  return (
    <>
      <div className={`layers ${open && !inline ? 'open' : ''}${open ? ' active' : ''}`}>
        <button className="layers-toggle" onClick={onToggle} aria-expanded={open} aria-label="Map layers and filters">
          <LayersIcon />
          <span className="layers-label">Layers</span>
          {changed > 0 && <span className="layers-badge" title={`${changed} change${changed > 1 ? 's' : ''} from the standard map`}>{changed}</span>}
          {open && !inline && <span className="layers-close" aria-hidden>✕</span>}
        </button>
        {open && !inline && <div className="layers-body">{panel}</div>}
      </div>
      {open && inline && (
        <>
          <div className="layers-backdrop" onClick={onToggle} />
          <div className="layers-sheet" role="dialog" aria-label="Map layers">
            <div className="layers-sheet-head">
              <h2>Map layers</h2>
              <button className="panel-close" onClick={onToggle} aria-label="Close map layers">✕</button>
            </div>
            <div className="layers-sheet-body">{panel}</div>
          </div>
        </>
      )}
    </>
  );
}

/** The lens's own layers first, then the rest ("Also show"), filters folded away. */
export function LayersPanel({ state, resolved, onChange, zoom, countryOptions = [], ais, counts }: { state: LayerState; resolved: LayerState; onChange: (s: LayerState) => void; zoom: number | null; countryOptions?: CountryOption[]; ais?: Ais; counts?: Record<string, number> }) {
  const set = (patch: Partial<LayerState>) => onChange({ ...state, ...patch });
  const lens = state.lens;
  const on = (t: Toggle) => isOn(lens, state.extra, t);
  const flip = (t: Toggle) => set({ extra: setToggle(lens, state.extra, t, !on(t)) });
  const own = LENS_DEFAULTS[lens].filter((t) => t !== 'discoveries');
  const others = TOGGLES.filter((t) => t !== 'discoveries' && !own.includes(t));
  const filters = activeFilterCount(state);
  const changed = changedCount(lens, state.extra);
  const lensLabel = LENSES.find((l) => l.id === lens)?.label ?? '';
  // in the overview (basins at world zoom) the ships wait for the basins to hand over, like the platforms; under the trade flows too
  const fromZoom = (t: Toggle) => (t === 'ships' && (resolved.visible.bubbles || resolved.world.flows) ? ZOOM_RUNGS.near : FROM_ZOOM[t]);
  const row = (t: Toggle, sub = false) => {
    const z = fromZoom(t);
    const later = on(t) && zoom != null && z != null && zoom < z;
    const n = layerCount(t, counts, ais?.data ? ais.data.vessels.length : null);
    return (
      <label key={t} className={`switch-row${sub ? ' sub' : ''}${n ? ' counted' : ''}`} {...hint(`layer-${t}`, { side: 'left', note: n ? `${n} ${t === 'ships' ? 'in the latest update' : 'in the data, worldwide'}.` : undefined })}>
        <input type="checkbox" checked={on(t)} onChange={() => flip(t)} />
        <span className="switch" />
        <span>{ROWS[t].label}</span>
        {later ? <span className="muted small zoom-hint"> zoom in to see</span> : ROWS[t].hint && <span className="muted small"> {ROWS[t].hint}</span>}
        {n && <span className="layer-count">{n}</span>}
      </label>
    );
  };
  const rows = (list: Toggle[]) =>
    list.map((t) => (
      <div key={t}>
        {row(t)}
        {t === 'fields' && on('fields') && row('discoveries', true)}
        {t === 'ships' && on('ships') && <ShipDetails state={state} set={set} ais={ais} />}
      </div>
    ));

  return (
    <div className="layers-panel">
      <div className="kicker">{lensLabel}</div>
      {rows(own)}
      <div className="sep" />
      <div className="kicker">Also show</div>
      {rows(others)}

      {resolved.visible.fields && (
        <details className="more-layers" open={filters > 0 || undefined}>
          <summary>
            Filters {filters > 0 && <span className="muted small">· {filters} on</span>}
          </summary>
          <div className="seg full" role="group" aria-label="Hydrocarbon">
            {(['all', 'oil', 'gas'] as const).map((k) => (
              <button key={k} className={(state.hcFilter ?? 'all') === k ? 'on' : ''} onClick={() => set({ hcFilter: k })}>
                {k === 'all' ? 'All' : k === 'oil' ? 'Oil' : 'Gas'}
              </button>
            ))}
          </div>
          <label className="switch-row">
            <input type="checkbox" checked={!!state.producingOnly} onChange={() => set({ producingOnly: !state.producingOnly })} />
            <span className="switch" />
            <span>Producing fields only</span>
          </label>
          <label className="switch-row">
            <input type="checkbox" checked={state.showInactive} onChange={() => set({ showInactive: !state.showInactive })} />
            <span className="switch" />
            <span>Shut down / removed</span>
            <span className="muted small"> also planned pipelines</span>
          </label>
          <label className="filter-control">
            <span>Minimum production <b>{state.minProductionKboed ? `${state.minProductionKboed} kboe/d` : 'Any'}</b></span>
            <input type="range" min="0" max="2000" step="25" value={state.minProductionKboed} onChange={(e) => set({ minProductionKboed: Number(e.target.value) })} />
          </label>
          <label className="filter-control">
            <span>Minimum field area <b>{state.minAreaKm2 ? `${state.minAreaKm2} km²` : 'Any'}</b></span>
            <input type="range" min="0" max="5000" step="25" value={state.minAreaKm2} onChange={(e) => set({ minAreaKm2: Number(e.target.value) })} />
          </label>
          <div className="small muted">Fields without polygon geometry remain visible.</div>
          {countryOptions.length > 1 && <CountryFilter state={state} set={set} options={countryOptions} />}
        </details>
      )}

      {/* layer choices are remembered between visits – this is the way back to what the lens shows by itself */}
      {(changed > 0 || filters > 0) && (
        <button className="link-btn layers-reset" onClick={() => set({ extra: {}, ...NO_FILTERS })}>Reset to the standard map</button>
      )}
    </div>
  );
}

/** Filters as a first visit has them. */
export const NO_FILTERS: Pick<LayerState, 'hcFilter' | 'producingOnly' | 'showInactive' | 'minProductionKboed' | 'minAreaKm2' | 'countries'> = {
  hcFilter: 'all',
  producingOnly: false,
  showInactive: false,
  minProductionKboed: 0,
  minAreaKm2: 0,
  countries: [],
};

/** Show only some countries (e.g. to compare the Netherlands and Denmark). */
function CountryFilter({ state, set, options }: { state: LayerState; set: (patch: Partial<LayerState>) => void; options: CountryOption[] }) {
  const picked = new Set(state.countries ?? []);
  const [q, setQ] = useState('');
  const toggle = (code: string) => {
    const next = new Set(picked);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    set({ countries: [...next] });
  };
  const shown = q.trim() ? options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase())) : options;
  return (
    <details className="more-layers country-filter" open={picked.size > 0}>
      <summary>
        Countries <span className="muted small">· {picked.size ? `${picked.size} of ${options.length}` : `all ${options.length}`}</span>
      </summary>
      {options.length > 8 && (
        <input className="country-search" type="search" placeholder="Find a country…" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      <div className="country-list">
        {shown.map((o) => (
          <label key={o.code} className="country-row">
            <input type="checkbox" checked={picked.has(o.code)} onChange={() => toggle(o.code)} />
            <span>{o.name}</span>
            <span className="muted small">{o.oe12 > 0 ? oeRow(msm3ToKboed(o.oe12, 365)) : ''}</span>
          </label>
        ))}
      </div>
      {picked.size > 0 && (
        <button className="link-btn small" onClick={() => set({ countries: [] })}>Show all countries</button>
      )}
    </details>
  );
}

/** Ships switched on: which kinds, tracks, and how fresh the data is. */
function ShipDetails({ state, set, ais }: { state: LayerState; set: (patch: Partial<LayerState>) => void; ais?: Ais }) {
  const t = state.tankers;
  const patch = (p: Partial<LayerState['tankers']>) => set({ tankers: { ...t, ...p } });
  const counts = ais?.data?.counts ?? {};
  return (
    <details className="more-layers sub">
      <summary>
        Kinds &amp; tracks{' '}
        <span className="muted small">
          · {VESSEL_CATEGORIES.filter((c) => t.cats[c]).length} of {VESSEL_CATEGORIES.length}
          {ais?.data ? ` · updated ${ago(Date.parse(ais.data.generatedAt) / 1000)}` : ''}
        </span>
      </summary>
      {ais?.status === 'missing' && <div className="small muted">No AIS data published yet – see “Live tankers” in docs/DEPLOY.md.</div>}
      {ais?.status === 'loading' && <div className="small muted">Loading ship positions…</div>}
      <div className="tanker-cats">
        {VESSEL_CATEGORIES.map((c) => (
          <label key={c} className="tanker-row">
            <input type="checkbox" checked={t.cats[c]} onChange={() => patch({ cats: { ...t.cats, [c]: !t.cats[c] } })} />
            <img className="legend-ship" src={shipIconUrl(c)} alt="" />
            <span>{VESSEL_LABELS[c]}{VESSEL_HINTS[c] && <span className="muted small"> {VESSEL_HINTS[c]}</span>}</span>
            <span className="muted small">{counts[c] ?? ''}</span>
          </label>
        ))}
        <label className="switch-row">
          <input type="checkbox" checked={t.tracks} onChange={() => patch({ tracks: !t.tracks })} />
          <span className="switch" />
          <span>Tracks, last 48 h</span>
        </label>
        <div className="small muted">
          <ByInput mouse="Click" touch="Tap" /> a ship for where it loaded and discharged. Positions move with course and speed between reports.</div>
      </div>
    </details>
  );
}
