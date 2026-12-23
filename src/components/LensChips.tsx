import { LENS_CHIPS, changedCount } from '../../shared/lensCore.ts';
import { useEffect, useRef, useState } from 'react';
import type { Lens, LayerState } from '../types';

const HINTS: Partial<Record<Lens, string>> = {
  oilgas: 'Fields, production, platforms, pipelines and wells',
  energy: 'Country production and consumption, trade flows and live ships',
  emissions: 'Gas flaring and greenhouse-gas emissions',
};

/** The app's views of today under the search box: each sets the map's layers and the Explore panel. */
export default function LensChips({ state, onLens }: { state: LayerState; onLens: (lens: Lens) => void }) {
  const row = useRef<HTMLDivElement>(null);
  /** the sides where chips are scrolled out of sight: only those fade */
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    // the row's own width, and the chips' ("+2" when layers were changed)
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const chip of el.children) ro.observe(chip);
    return () => { el.removeEventListener('scroll', measure); ro.disconnect(); };
  }, []);
  // the chosen lens is never left half hidden
  useEffect(() => {
    row.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [state.lens]);
  return (
    <div ref={row} className={`quick-filters lens-chips${more.left ? ' more-left' : ''}${more.right ? ' more-right' : ''}`} role="tablist" aria-label="What the map is about">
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
