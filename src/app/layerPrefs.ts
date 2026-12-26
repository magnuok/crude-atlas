import { normalizeLens } from '../../shared/lensCore.ts';
import type { LayerState, Lens, Toggle } from '../types';

const DEFAULT_LAYERS: LayerState = {
  lens: 'oilgas',
  extra: {},
  // mode, visible, world.countries/flows and tankers.on are derived from lens + extra (resolveLayers)
  mode: 'regions',
  visible: {
    density: true,
    fields: true,
    bubbles: true,
    discoveries: true,
    facilities: true,
    downstream: false,
    subsea: false,
    flaring: false,
    emissions: false,
    storage: false,
    pipelines: true,
    wellbores: false,
    licences: false,
    grid: false,
  },
  fieldColor: 'hc',
  showInactive: false,
  basemap: 'dark',
  sources: {},
  countries: [],
  imagery: 'map',
  minProductionKboed: 0,
  minAreaKm2: 0,
  hcFilter: 'all',
  producingOnly: false,
  world: { countries: true, flows: true, metric: 'balance', fuel: 'total', allFlows: false },
  tankers: { on: true, cats: { shuttle: true, crude: true, lng: true, lpg: false, product: false }, tracks: false },
};

/** Saved with the choices. Those without it are from when Paper was the default and was saved on every visit, chosen or not. */
const INK_DEFAULT = 2;

export function saveLayerPrefs(layers: LayerState) {
  try { localStorage.setItem('ogm.layers', JSON.stringify({ ...layers, version: INK_DEFAULT })); } catch { /* ignore */ }
}

/**
 * Layer choices from the last visit (the user's changes to the lenses, filters, theme). The app always starts on
 * Oil & gas unless a link names another lens; prefs from before lenses (no `extra`) start without changes.
 */
export function loadLayerPrefs(lens: Lens): LayerState {
  try {
    const saved = JSON.parse(localStorage.getItem('ogm.layers') ?? 'null');
    const { version, ...s } = saved ?? {};
    if (version !== INK_DEFAULT) delete s.basemap;
    if (saved) return { ...DEFAULT_LAYERS, ...s, lens, extra: s.extra && typeof s.extra === 'object' ? s.extra : {}, visible: { ...DEFAULT_LAYERS.visible, ...s.visible }, world: { ...DEFAULT_LAYERS.world, ...s.world }, tankers: { ...DEFAULT_LAYERS.tankers, ...s.tankers, cats: { ...DEFAULT_LAYERS.tankers.cats, ...s.tankers?.cats } }, sources: { ...s.sources }, countries: Array.isArray(s.countries) ? s.countries : [] };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_LAYERS, lens };
}

/** The lens a link asks for: ?lens=, or the older ?country= / ?tab=countries (World energy) and ?year= (History). */
export function startLens(params: URLSearchParams): Lens {
  if (params.get('lens')) return normalizeLens(params.get('lens'));
  if (params.get('country') || params.get('trade') || params.get('tab') === 'countries') return 'energy';
  if (params.get('year') || params.get('tab') === 'history') return 'history';
  return 'oilgas';
}

/** The switch a feature belongs to – turned on when the feature is opened from search, Near me or a list. */
export function toggleOf(kind: string): Toggle {
  switch (kind) {
    case 'field': return 'fields';
    case 'discovery': return 'discoveries';
    case 'pipeline': return 'pipelines';
    case 'wellbore': return 'wells';
    case 'flare': return 'flaring';
    case 'emission': return 'emissions';
    case 'storage': return 'storage';
    case 'licence': return 'licences';
    case 'vessel': return 'ships';
    default: return 'facilities';
  }
}

/** The switch that shows an opened feature. A CO₂ pipeline is drawn with the CO₂ storage too: then that will do. */
export function layerToShow(p: { kind: string; medium?: unknown }, on: { storage: boolean }): Toggle {
  return on.storage && p.medium === 'Co2 injection' ? 'storage' : toggleOf(p.kind);
}
