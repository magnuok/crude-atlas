/**
 * Lenses: the four main views of the app (three chips under the search box; History opens from the rail). A lens is a preset of map
 * layers, not a lock – the user can add or remove switches; those choices are kept as overrides (`extra`)
 * and survive a lens switch. `resolveLayers` turns lens + overrides into the layer state the map draws.
 */
import type { LayerState, Lens, Toggle } from '../src/types.ts';

export const LENSES: { id: Lens; label: string }[] = [
  { id: 'oilgas', label: 'Fields & infrastructure' },
  { id: 'energy', label: 'Countries & trade' },
  { id: 'emissions', label: 'Emissions' },
  { id: 'history', label: 'History' },
];
/** The chips under the search box: today's map. History, the timeline, sits with the Tour (rail; phones: More). */
export const LENS_CHIPS: { id: Lens; label: string }[] = LENSES.filter((l) => l.id !== 'history');

export const LENS_DEFAULTS: Record<Lens, Toggle[]> = {
  oilgas: ['fields', 'discoveries', 'facilities', 'pipelines', 'wells'],
  energy: ['countries', 'flows', 'ships'],
  emissions: ['flaring', 'emissions', 'storage', 'fields'],
  history: ['fields', 'facilities', 'pipelines'],
};

export const TOGGLES: Toggle[] = ['fields', 'discoveries', 'facilities', 'pipelines', 'wells', 'licences', 'ships', 'flaring', 'emissions', 'storage', 'countries', 'flows'];

export const normalizeLens = (lens: unknown): Lens => (String(lens) in LENS_DEFAULTS ? (lens as Lens) : 'oilgas');

const isDefault = (lens: unknown, t: Toggle) => LENS_DEFAULTS[normalizeLens(lens)].includes(t);

export function isOn(lens: Lens, extra: Partial<Record<Toggle, boolean>> | undefined, t: Toggle): boolean {
  const o = extra?.[t];
  return typeof o === 'boolean' ? o : isDefault(lens, t);
}

/** The overrides with switch `t` set; an override that equals the lens default is dropped. */
export function setToggle(lens: Lens, extra: Partial<Record<Toggle, boolean>> | undefined, t: Toggle, on: boolean): Partial<Record<Toggle, boolean>> {
  const next = { ...extra };
  if (on === isDefault(lens, t)) delete next[t];
  else next[t] = on;
  return next;
}

/** How many switches differ from the lens default ("+n" on the lens chip). */
export function changedCount(lens: Lens, extra: Partial<Record<Toggle, boolean>> | undefined): number {
  return TOGGLES.filter((t) => isOn(lens, extra, t) !== isDefault(lens, t)).length;
}

/** Lens + overrides → the layer state the map draws (visible layers, map mode, world layers, ships, field colour). */
export function resolveLayers(state: LayerState): LayerState {
  const lens = normalizeLens(state.lens);
  const on = (t: Toggle) => isOn(lens, state.extra, t);
  const fields = on('fields');
  const facilities = on('facilities');
  const licences = on('licences');
  const faint = lens === 'emissions';
  const visible = {
    ...state.visible,
    fields,
    // the production bubbles belong to fields – in Emissions the fields are only a faint background
    bubbles: fields && !faint,
    discoveries: fields && on('discoveries'),
    facilities,
    downstream: facilities,
    subsea: facilities,
    density: facilities && !faint,
    pipelines: on('pipelines'),
    wellbores: on('wells'),
    licences,
    grid: licences,
    flaring: on('flaring'),
    emissions: on('emissions'),
    storage: on('storage'),
  };
  const world = { ...state.world, countries: on('countries'), flows: on('flows') };
  const anyWorld = world.countries || world.flows;
  const anyInfra = (['fields', 'facilities', 'pipelines', 'wellbores', 'licences', 'flaring', 'emissions', 'storage'] as const).some((k) => visible[k]);
  return {
    ...state,
    lens,
    visible,
    world,
    tankers: { ...state.tankers, on: on('ships') },
    mode: anyWorld ? (anyInfra ? 'both' : 'world') : 'regions',
    fieldColor: faint ? 'faint' : 'hc',
  };
}

/** The tile index's count for each switch (scripts/build-tiles.mjs `counts`). */
const COUNT_KEY: Partial<Record<Toggle, string>> = { fields: 'fields', discoveries: 'discoveries', facilities: 'facilities', pipelines: 'pipelines', wells: 'wellbores', licences: 'licences', flaring: 'flares', emissions: 'emissions', storage: 'storage' };

/**
 * How many of a layer the data holds, for the Layers panel ("11,853"): from the tile index, ships from the live
 * AIS file. null when not known (the world layers, an index from before the counts, AIS not loaded).
 */
export function layerCount(t: Toggle, counts: Record<string, number> | undefined, ships: number | null): string | null {
  const n = t === 'ships' ? ships : counts?.[COUNT_KEY[t] ?? ''];
  return typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('en') : null;
}
