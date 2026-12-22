import { LENS_CHIPS, changedCount } from '../lib/lensCore.mjs';
import type { Lens, LayerState } from '../types';

const HINTS: Partial<Record<Lens, string>> = {
  oilgas: 'Fields, production, platforms, pipelines and wells',
  energy: 'Country production and consumption, trade flows and live ships',
  emissions: 'Gas flaring and greenhouse-gas emissions',
};

/** The app's views of today under the search box: each sets the map's layers and the Explore panel. */
export default function LensChips({ state, onLens }: { state: LayerState; onLens: (lens: Lens) => void }) {
  return (
    <div className="quick-filters lens-chips" role="tablist" aria-label="What the map is about">
      {LENS_CHIPS.map((l) => {
        const on = state.lens === l.id;
        const n = on ? changedCount(state.lens, state.extra) : 0;
        return (
          <button key={l.id} role="tab" aria-selected={on} className={`quick-chip${on ? ' on' : ''}`} onClick={() => onLens(l.id)} title={HINTS[l.id]}>
            {l.label}
            {n > 0 && <span className="lens-plus" title={`${n} layer${n > 1 ? 's' : ''} changed from this lens – see Layers`}>+{n}</span>}
          </button>
        );
      })}
    </div>
  );
}
