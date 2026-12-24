import type { ExpressionSpecification, LayerSpecification, StyleSpecification, SymbolLayerSpecification } from 'maplibre-gl';
import { focusFilter, type MapFocus } from './focus';
import { EMISSION_COLOR, FLARE_COLOR, HC_COLORS, HC_FALLBACK, PIPE_COLORS, PROD_RAMP } from '../config/colors';
import { emissionOpacity, emissionRadius } from './emissionCircle.ts';
import { STORAGE_COLOR } from '../../shared/storageCore.ts';
import { RECOVERY_ICON } from './icons';
import type { LayerId, LayerState } from '../types';
import { LABEL_FONT } from './basemap';
import { HUB_TEXT, PART_LABELS_FROM, circleShown, fieldRadius, hubLabelOffset, hubRadius, isPart, markLabelAnchor, markLabelOffset, nameSize, productionFill, productionText } from '../lib/productionCore.ts';

/**
 * Satellite imagery (Esri World Imagery) with Esri's boundaries & place names on top.
 * The glyphs (fonts of our own label layers) are set by MapView from src/map/basemap.ts.
 *
 * With VITE_ARCGIS_KEY (an ArcGIS Location Platform API key – GitHub secret ARCGIS_KEY) the tiles come
 * from Esri's keyed basemap service, which is licensed for commercial apps (free tier ~2 M tiles/month,
 * then billed per 1 000 tiles). The key ends up in the browser: restrict it to our domains ("referrers")
 * and to basemap access in the ArcGIS dashboard. Without a key the old keyless endpoint is used – fine
 * for development and the free phase, not for a commercial launch (docs/LICENSING.md).
 * Esri requires "Powered by Esri" plus the imagery providers in the map attribution.
 */
const ARCGIS_KEY = import.meta.env.VITE_ARCGIS_KEY?.trim();
const esriTiles = (service: string) =>
  ARCGIS_KEY
    ? `https://ibasemaps-api.arcgis.com/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(ARCGIS_KEY)}`
    : `https://server.arcgisonline.com/ArcGIS/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`;

export const SATELLITE: StyleSpecification = {
  version: 8,
  sources: {
    'sat-imagery': {
      type: 'raster',
      tiles: [esriTiles('World_Imagery')],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Powered by <a href="https://www.esri.com/" target="_blank">Esri</a> | Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
    'sat-labels': {
      type: 'raster',
      tiles: [esriTiles('Reference/World_Boundaries_and_Places')],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [
    { id: 'sat-bg', type: 'background', paint: { 'background-color': '#0b1220' } },
    { id: 'sat-imagery', type: 'raster', source: 'sat-imagery' },
    { id: 'sat-labels', type: 'raster', source: 'sat-labels', paint: { 'raster-opacity': 0.85 } },
  ],
};

/** Label/halo colours follow the map underneath: imagery is dark, like the Ink theme. */
/** The glow under the fields has faded out by here */
export const GLOW_UNTIL = 7.5;
/** Its colours, from nothing to the most production; the legend shows the same ramp */
export const glowRamp = (dark: boolean): [number, string][] => [
  [0, 'rgba(251,191,36,0)'],
  [0.15, dark ? 'rgba(251,191,36,0.25)' : 'rgba(251,191,36,0.3)'],
  [0.4, 'rgba(249,115,22,0.55)'],
  [0.7, 'rgba(234,88,12,0.75)'],
  [1, 'rgba(190,24,93,0.85)'],
];
export const darkMap = (state: Pick<LayerState, 'basemap' | 'imagery'>) => state.basemap === 'dark' || state.imagery === 'satellite';

/** Infrastructure layers: id = source layer in the vector tiles (scripts/build-tiles.mjs) → snapshot file name */
export const SOURCES = {
  fields: 'fields',
  discoveries: 'discoveries',
  facilities: 'facilities',
  pipelines: 'pipelines',
  wellbores: 'wellbores',
  licences: 'licences',
  grid: 'quadrants',
  fieldpoints: 'fieldpoints',
  /** only from supplementary layer sources (public/data/extra/flaring) */
  flares: 'flares',
  /** Climate TRACE estimates and reported CO₂ per site (public/data/extra/emissions, site-emissions) */
  emissions: 'emissions',
  /** only from the CO₂ storage layer source (public/data/extra/storage): the areas, and a point for each */
  storage: 'storage',
  storagepoints: 'storagepoints',
  /** production bubbles merged per hub, one set per zoom up to CLUSTER_UNTIL */
  prodclusters: 'prodclusters',
  /** facilities per 0.25° cell, for the heatmap when zoomed out */
  density: 'density',
} as const;
export type SourceId = keyof typeof SOURCES;

/** Which sources a UI layer needs (sources are lazily loaded the first time a layer is shown). */
export const LAYER_SOURCES: Record<LayerId, SourceId> = {
  downstream: 'facilities',
  density: 'density',
  fields: 'fields',
  discoveries: 'discoveries',
  facilities: 'facilities',
  subsea: 'facilities',
  flaring: 'flares',
  emissions: 'emissions',
  storage: 'storage',
  pipelines: 'pipelines',
  wellbores: 'wellbores',
  licences: 'licences',
  grid: 'grid',
  bubbles: 'fieldpoints',
};

/** Facility categories of the "Refineries, LNG & terminals" layer – away from the oil fields, drawn smaller. */
export const DOWNSTREAM = ['refinery', 'lng', 'terminal'];
/** Layer of a facility: subsea templates and downstream plants have toggles of their own. */
export const facilityLayer = (category: unknown): LayerId =>
  category === 'subsea' ? 'subsea' : DOWNSTREAM.includes(String(category)) ? 'downstream' : 'facilities';

/** Below this zoom neighbouring production bubbles are shown merged (scripts/build-tiles.mjs clusterProduction). */
export const CLUSTER_UNTIL = 7;

const match = (prop: string, colors: Record<string, string>, fallback: string): ExpressionSpecification =>
  ['match', ['get', prop], ...Object.entries(colors).flat(), fallback] as unknown as ExpressionSpecification;

const hover = (a: number | string, b: unknown) =>
  ['case', ['boolean', ['feature-state', 'hover'], false], a, b] as unknown as ExpressionSpecification;
const selected = (a: number | string, b: unknown) =>
  ['case', ['boolean', ['feature-state', 'selected'], false], a, b] as unknown as ExpressionSpecification;

const COMPANY_GREY = '#334155';
/** feature-state 'cshare' (0–100) is set on fields/fieldpoints when a company is in focus */
const inCompany = ['>', ['to-number', ['feature-state', 'cshare'], 0], 0];
const minValue = (property: string, value: number) =>
  value <= 0
    ? ['all']
    : ['any', ['!', ['has', property]], ['==', ['get', property], null], ['>=', ['to-number', ['get', property], 0], value]];
/** Quick filter "Oil" / "Gas": mixed fields (OIL/GAS, GAS/CONDENSATE …) count for both where they contain it. */
const hcFilter = (state: LayerState) =>
  !state.hcFilter || state.hcFilter === 'all' ? ['all'] : ['in', state.hcFilter === 'oil' ? 'OIL' : 'GAS', ['upcase', ['to-string', ['get', 'hc']]]];
/** Quick filter "Producing": status says so, or there is production in the last 12 months. */
const producingFilter = (state: LayerState) =>
  state.producingOnly ? ['any', ['==', ['get', 'status'], 'Producing'], ['>', ['to-number', ['get', 'oe12'], 0], 0]] : ['all'];
const fieldFilter = (state: LayerState, time?: TimeFilter): ExpressionSpecification =>
  [
    'all',
    state.showInactive ? ['all'] : ['!=', ['get', 'status'], 'Shut down'],
    hcFilter(state),
    producingFilter(state),
    minValue('oe12', state.minProductionKboed / 17.23),
    minValue('areaKm2', state.minAreaKm2),
    existedBy(time, ['get', 'discoveryYear'], ['get', 'startYear']),
  ] as unknown as ExpressionSpecification;

/**
 * Zoomed out, production is shown merged (basins, then hubs) – unless a filter, a company or country in focus or the
 * timeline asks for the individual fields.
 */
export const clusteredView = (state: LayerState, focus: boolean, time?: TimeFilter) =>
  !focus && !time && (state.hcFilter ?? 'all') === 'all' && !state.minProductionKboed && !state.minAreaKm2 && !(state.countries?.length);

/** History mode: only show features that existed in `year` (at `present` everything is shown). */
export interface TimeFilter {
  year: number;
  present: number;
}

/**
 * True when the earliest of the given year expressions is ≤ the selected year. Features without any
 * date are hidden in the past – we can only show what we can date – but visible at the present day.
 * A "YYYY-MM-DD" string is accepted as well as a plain year.
 */
function existedBy(time: TimeFilter | undefined, ...candidates: unknown[]): unknown {
  if (!time || time.year >= time.present) return ['all'];
  const asYear = (expr: unknown) => ['to-number', ['slice', ['to-string', ['coalesce', expr, 9999]], 0, 4]];
  return ['<=', ['min', ...candidates.map(asYear)], time.year];
}
const withTime = (filter: unknown, time: TimeFilter | undefined, ...candidates: unknown[]): ExpressionSpecification =>
  ['all', filter, existedBy(time, ...candidates)] as unknown as ExpressionSpecification;

/** Field colour; with a company in focus (`inFocus`: its fields, see focus.ts) the other fields are grey. */
export function fieldFill(mode: LayerState['fieldColor'], inFocus?: ExpressionSpecification | false): ExpressionSpecification {
  if (inFocus !== undefined) {
    return (inFocus === false ? COMPANY_GREY : ['case', inFocus, fieldFill(mode), COMPANY_GREY]) as unknown as ExpressionSpecification;
  }
  if (mode === 'faint') return '#94a3b8' as unknown as ExpressionSpecification;
  if (mode === 'production') {
    return ['interpolate', ['linear'], ['coalesce', ['get', 'oe12'], 0], ...PROD_RAMP.flat()] as unknown as ExpressionSpecification;
  }
  return match('hc', HC_COLORS, HC_FALLBACK);
}

const textFont = LABEL_FONT;
/** "Troll\n764 kboe/d", the output in amber; fields below ~50 kboe/d by name only */
const nameAndOutput = (dark: boolean) =>
  ['case', ['>', ['to-number', ['get', 'oe12'], 0], 3],
    ['format', ['get', 'name'], {}, '\n', {}, productionText(), { 'font-scale': 0.85, 'text-color': dark ? '#fde68a' : '#92400e' }],
    ['format', ['get', 'name'], {}]] as unknown as ExpressionSpecification;
const largestFirst = ['-', 0, ['to-number', ['get', 'oe12'], 0]] as unknown as ExpressionSpecification;

/** The selected pipeline's layers, bottom first: a glow, a casing that stands out from the map, and the line in its own colour. */
const PIPE_HIGHLIGHT = [
  { id: 'pipelines-selected-glow', extra: 7, blur: 6, opacity: 0.4, casing: false },
  { id: 'pipelines-selected-casing', extra: 1.8, blur: 0, opacity: 0.9, casing: true },
  { id: 'pipelines-selected-line', extra: 0, blur: 0, opacity: 1, casing: false },
];
export const PIPE_HIGHLIGHT_IDS = PIPE_HIGHLIGHT.map((x) => x.id);
const NO_PIPE = ['==', ['get', 'id'], ''] as unknown as ExpressionSpecification;
/** Opacity of the other pipelines while one is selected. */
export const PIPE_DIM = 0.5;

/** Map layers, grouped by UI layer id. Order = draw order (bottom first). */
export function buildLayers(state: LayerState, focus: MapFocus | null = null, time?: TimeFilter): { group: LayerId; layer: LayerSpecification }[] {
  const company = focus?.kind === 'company';
  const dark = darkMap(state);
  const halo = dark ? '#0b1020' : '#ffffff';
  const text = dark ? '#e2e8f0' : '#1e293b';
  const fields = fieldFilter(state, time);
  // discoveries are by definition not producing – "Producing" hides them
  const discoveries = withTime(['all', ['!', ['to-boolean', ['get', 'fieldNpdid']]], hcFilter(state), state.producingOnly ? ['==', 1, 0] : ['all']], time, ['get', 'discoveryYear']);
  const pipelines = withTime(state.showInactive ? ['all'] : ['==', ['get', 'phase'], 'IN SERVICE'], time, ['get', 'startYear'], ['get', 'startup']);
  const co2Pipelines = ['all', pipelines, ['==', ['get', 'medium'], 'Co2 injection']] as unknown as ExpressionSpecification;
  const exploring = ['==', ['get', 'stage'], 'Exploring'] as unknown as ExpressionSpecification;
  const recovery = ['==', ['get', 'stage'], 'Oil recovery'] as unknown as ExpressionSpecification;
  const subsea = withTime(['all', ['==', ['get', 'category'], 'subsea'], state.showInactive ? true : ['get', 'active']], time, ['get', 'startup']);
  const surface = withTime(
    // thousands of compressor stations in North America: only from zoom 5
    ['all', ['!=', ['get', 'category'], 'subsea'], ['!', ['in', ['get', 'category'], ['literal', DOWNSTREAM]]], state.showInactive ? true : ['get', 'active'], ['any', ['!=', ['get', 'category'], 'compressor'], ['>=', ['zoom'], 5]]],
    time,
    ['get', 'startup'],
  );
  // merged bubbles only carry production, name and type: with a filter or a company in focus every field is shown on its own
  const clustered = clusteredView(state, !!focus, time);
  // production is on the map: as a circle where a field has no outline to carry it (or a small one), else as its fill
  const production = state.visible.bubbles && !time;
  // with a company in focus every circle stays: it shows the net share, the fill the share in per cent
  const markEdge = dark ? '#0b1020' : '#ffffff';
  // with a company in focus its assets inside a field are what it owns; otherwise they are details of the field
  const partsLate = company ? ['all'] : ['any', ['!', isPart], ['>=', ['zoom'], PART_LABELS_FROM]];
  const productionLabel = {
    'text-field': nameAndOutput(dark),
    'text-size': company ? 12 : nameSize(),
    'text-font': textFont,
    'text-max-width': 8,
    'text-anchor': markLabelAnchor(company),
    'text-radial-offset': markLabelOffset(company),
    'symbol-sort-key': largestFirst,
  };
  const downstream = withTime(['all', ['in', ['get', 'category'], ['literal', DOWNSTREAM]], state.showInactive ? true : ['get', 'active']], time, ['get', 'startup']);
  // size by capacity (kboe/d): 0.8× for a small terminal, up to 1.2× for the largest refineries and LNG plants
  const capScale = ['min', 1.2, ['+', 0.8, ['/', ['coalesce', ['get', 'cap'], 0], 1000]]];

  const specs: { group: LayerId; layer: LayerSpecification }[] = [
    // --- Infrastructure density – a glow where platforms and plants cluster, fading out as they appear -------
    {
      group: 'density',
      layer: {
        id: 'density-heat',
        type: 'heatmap',
        source: 'density',
        maxzoom: GLOW_UNTIL,
        paint: {
          // per 0.25° cell: p = production (kboe/d), n = facilities. Production leads, so the glow is brightest
          // where the oil and gas come from – counting installations alone made the well-documented US and
          // North Sea outshine the Gulf; installations still show where there is infrastructure but little output.
          // Log scales so the biggest basins don't drown out everything else. Older data has no p: facilities only.
          'heatmap-weight': [
            'case',
            ['has', 'p'],
            ['max', ['min', 1, ['/', ['ln', ['+', 1, ['get', 'p']]], 6.5]], ['*', 0.45, ['min', 1, ['/', ['ln', ['+', 1, ['get', 'n']]], 4]]]],
            ['min', 1, ['/', ['ln', ['+', 1, ['get', 'n']]], 4]],
          ],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 1.1, 4, 1.4, 7, 2],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 6, 3, 14, 5, 24, 7, 40],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 4.5, 0.6, 7, 0],
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            ...glowRamp(dark).flat(),
          ],
        },
      },
    },
    // --- Block grid -------------------------------------------------------
    {
      group: 'grid',
      layer: {
        id: 'grid-line',
        minzoom: ZOOM_RUNGS.closest,
        type: 'line',
        source: 'grid',
        paint: { 'line-color': dark ? '#334155' : '#94a3b8', 'line-width': 0.6, 'line-opacity': 0.8 },
      },
    },
    {
      group: 'grid',
      layer: {
        id: 'grid-label',
        type: 'symbol',
        source: 'grid',
        minzoom: ZOOM_RUNGS.closest,
        layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-font': textFont },
        paint: { 'text-color': dark ? '#64748b' : '#64748b' },
      },
    },
    // --- Licences ---------------------------------------------------------
    {
      group: 'licences',
      layer: {
        id: 'licences-fill',
        minzoom: ZOOM_RUNGS.closest,
        type: 'fill',
        source: 'licences',
        paint: { 'fill-color': '#60a5fa', 'fill-opacity': hover(0.18, 0.05) },
      },
    },
    {
      group: 'licences',
      layer: {
        id: 'licences-line',
        minzoom: ZOOM_RUNGS.closest,
        type: 'line',
        source: 'licences',
        paint: { 'line-color': '#60a5fa', 'line-width': selected(2.5, 0.8), 'line-opacity': 0.7 },
      },
    },
    // --- CO₂ storage: exploration licences – an outline, under the fields; from the region rung on --------
    {
      group: 'storage',
      layer: {
        id: 'storage-exploring-fill',
        minzoom: ZOOM_RUNGS.region,
        type: 'fill',
        source: 'storage',
        filter: exploring,
        paint: { 'fill-color': STORAGE_COLOR, 'fill-opacity': hover(0.16, 0.04) },
      },
    },
    {
      group: 'storage',
      layer: {
        id: 'storage-exploring-line',
        minzoom: ZOOM_RUNGS.region,
        type: 'line',
        source: 'storage',
        filter: exploring,
        paint: { 'line-color': STORAGE_COLOR, 'line-width': selected(3, 1.2), 'line-dasharray': [3, 2], 'line-opacity': 0.85 },
      },
    },
    // --- Discoveries ------------------------------------------------------
    {
      group: 'discoveries',
      layer: {
        id: 'discoveries-fill',
        type: 'fill',
        source: 'discoveries',
        filter: discoveries,
        paint: { 'fill-color': match('hc', HC_COLORS, HC_FALLBACK), 'fill-opacity': hover(0.45, 0.2) },
      },
    },
    {
      group: 'discoveries',
      layer: {
        id: 'discoveries-line',
        type: 'line',
        source: 'discoveries',
        filter: discoveries,
        paint: {
          'line-color': selected('#ffffff', match('hc', HC_COLORS, HC_FALLBACK)),
          'line-width': selected(2.5, 1),
          'line-dasharray': [2, 1.5],
        },
      },
    },
    // --- Fields -----------------------------------------------------------
    {
      group: 'fields',
      layer: {
        id: 'fields-fill',
        type: 'fill',
        source: 'fields',
        filter: fields,
        paint: {
          'fill-color': fieldFill(state.fieldColor, company ? focusFilter('fields', focus) : undefined),
          // with a company in focus: stronger the larger its share; fields it only operates at the usual strength
          'fill-opacity': company
            ? hover(0.9, ['case', inCompany, ['interpolate', ['linear'], ['to-number', ['feature-state', 'cshare'], 0], 0, 0.35, 100, 0.9], 0.6])
            : state.fieldColor === 'faint'
              ? hover(0.5, 0.18)
              : production && state.fieldColor === 'hc'
                ? productionFill((v) => hover(0.85, v))
                : hover(0.85, ['case', ['==', ['get', 'status'], 'Shut down'], 0.25, 0.6]),
        },
      },
    },
    {
      group: 'fields',
      layer: {
        id: 'fields-line',
        type: 'line',
        source: 'fields',
        filter: fields,
        paint: {
          'line-color': selected('#ffffff', dark ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.45)'),
          'line-width': selected(3, 0.7),
        },
      },
    },
    // --- CO₂ storage: sites in use or permitted, over the fields they often lie in -----------------------
    {
      group: 'storage',
      layer: {
        id: 'storage-sites-fill',
        type: 'fill',
        source: 'storage',
        filter: ['!', exploring] as unknown as ExpressionSpecification,
        paint: { 'fill-color': STORAGE_COLOR, 'fill-opacity': hover(0.6, ['case', ['==', ['get', 'stage'], 'Storing'], 0.42, 0.18]) },
      },
    },
    {
      group: 'storage',
      layer: {
        id: 'storage-sites-line',
        type: 'line',
        source: 'storage',
        filter: ['!', exploring] as unknown as ExpressionSpecification,
        paint: { 'line-color': STORAGE_COLOR, 'line-width': selected(3.5, 1.5) },
      },
    },
    // --- Pipelines (those that carry CO₂ also belong to the CO₂ storage: drawn with it when Pipelines is off) ---
    {
      group: state.visible.pipelines ? 'pipelines' : 'storage',
      layer: {
        id: state.visible.pipelines ? 'pipelines-line' : 'storage-pipes-line',
        type: 'line',
        source: 'pipelines',
        // no pipelines at world zoom: from the region rung on (the tiles hold none below it either)
        minzoom: ZOOM_RUNGS.region,
        filter: state.visible.pipelines ? pipelines : co2Pipelines,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': selected('#ffffff', match('medium', PIPE_COLORS, '#cbd5e1')),
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            4, ['*', ['coalesce', ['get', 'dimension'], 10], 0.03],
            9, ['*', ['coalesce', ['get', 'dimension'], 10], 0.12],
          ] as unknown as ExpressionSpecification,
          'line-opacity': hover(1, ['case', ['==', ['get', 'phase'], 'IN SERVICE'], 0.85, 0.35]),
        },
      },
    },
    {
      group: state.visible.pipelines ? 'pipelines' : 'storage',
      layer: {
        id: 'pipelines-label',
        type: 'symbol',
        source: 'pipelines',
        minzoom: 6,
        filter: state.visible.pipelines ? pipelines : co2Pipelines,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['coalesce', ['get', 'label'], ''],
          'text-size': 10,
          'text-font': textFont,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.2 },
      },
    },
    // --- Wellbores --------------------------------------------------------
    {
      group: 'wellbores',
      layer: {
        id: 'wellbores-circle',
        minzoom: ZOOM_RUNGS.closest,
        type: 'circle',
        source: 'wellbores',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1, 10, 3.5] as unknown as ExpressionSpecification,
          'circle-color': [
            'match', ['get', 'content'],
            ['OIL', 'OIL SHOWS'], HC_COLORS.OIL,
            ['GAS', 'GAS SHOWS'], HC_COLORS.GAS,
            ['OIL/GAS', 'OIL/GAS SHOWS', 'OIL/GAS/CONDENSATE'], HC_COLORS['OIL/GAS'],
            'GAS/CONDENSATE', HC_COLORS['GAS/CONDENSATE'],
            'DRY', dark ? '#475569' : '#94a3b8',
            dark ? '#64748b' : '#a1a1aa',
          ] as unknown as ExpressionSpecification,
          'circle-stroke-width': selected(2, 0),
          'circle-stroke-color': '#fff',
          'circle-opacity': 0.85,
        },
      },
    },
    // --- Subsea templates -------------------------------------------------
    {
      group: 'subsea',
      layer: {
        id: 'subsea-halo',
        type: 'circle',
        source: 'facilities',
        minzoom: ZOOM_RUNGS.closest,
        filter: subsea,
        paint: {
          'circle-radius': 9,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': selected(2.5, hover(1.5, 0)),
        },
      },
    },
    {
      group: 'subsea',
      layer: {
        id: 'subsea-icon',
        type: 'symbol',
        source: 'facilities',
        minzoom: ZOOM_RUNGS.closest,
        filter: subsea,
        layout: {
          'icon-image': 'fc-subsea',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.35, 10, 0.75] as unknown as ExpressionSpecification,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: { 'icon-opacity': ['case', ['get', 'active'], 0.95, 0.35] as unknown as ExpressionSpecification },
      },
    },
    // --- Gas flaring (VIIRS) – circle area ∝ gas flared in the latest year ----------
    {
      group: 'flaring',
      layer: {
        id: 'flaring-circle',
        type: 'circle',
        source: 'flares',
        paint: {
          // latest = million m³ flared in the latest year
          'circle-radius': [
            'interpolate', ['linear'], ['zoom'],
            2, ['max', 1.5, ['*', 0.3, ['sqrt', ['coalesce', ['get', 'latest'], 0]]]],
            6, ['max', 2.5, ['*', 0.8, ['sqrt', ['coalesce', ['get', 'latest'], 0]]]],
            10, ['max', 4, ['*', 1.3, ['sqrt', ['coalesce', ['get', 'latest'], 0]]]],
          ] as unknown as ExpressionSpecification,
          'circle-color': FLARE_COLOR,
          'circle-opacity': ['case', ['>', ['coalesce', ['get', 'latest'], 0], 0.5], 0.55, 0.2] as unknown as ExpressionSpecification,
          'circle-stroke-color': selected('#ffffff', hover('#ffffff', '#c2410c')),
          'circle-stroke-width': selected(2.5, hover(2, 0.6)),
        },
      },
    },
    // --- Emissions: reported CO₂ per site, Climate TRACE estimates elsewhere (src/map/emissionCircle.ts)
    {
      group: 'emissions',
      layer: {
        id: 'emissions-circle',
        type: 'circle',
        source: 'emissions',
        paint: {
          'circle-radius': emissionRadius as unknown as ExpressionSpecification,
          'circle-color': EMISSION_COLOR,
          'circle-opacity': emissionOpacity as unknown as ExpressionSpecification,
          'circle-stroke-color': selected('#ffffff', hover('#ffffff', EMISSION_COLOR)),
          'circle-stroke-width': selected(2.5, hover(2, 1)),
        },
      },
    },
    // --- Refineries, LNG plants & terminals – smaller and fainter, under the production facilities --------
    {
      group: 'downstream',
      layer: {
        id: 'downstream-halo',
        type: 'circle',
        source: 'facilities',
        filter: downstream,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 6, 10, 14] as unknown as ExpressionSpecification,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': selected(3, hover(2, 0)),
        },
      },
    },
    {
      group: 'downstream',
      layer: {
        id: 'downstream-icon',
        type: 'symbol',
        source: 'facilities',
        filter: downstream,
        layout: {
          'icon-image': ['concat', 'fc-', ['get', 'category'], ['case', ['get', 'processing'], '-p', '']] as unknown as ExpressionSpecification,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 2, ['*', 0.3, capScale], 6, ['*', 0.5, capScale], 9, ['*', 0.85, capScale], 11, 1] as unknown as ExpressionSpecification,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'cap'], 0]] as unknown as ExpressionSpecification,
        },
        paint: {
          'icon-opacity': ['interpolate', ['linear'], ['zoom'], 3, ['case', ['get', 'active'], 0.5, 0.25], 7, ['case', ['get', 'active'], 0.95, 0.4]] as unknown as ExpressionSpecification,
        },
      },
    },
    {
      group: 'downstream',
      layer: {
        id: 'downstream-label',
        type: 'symbol',
        source: 'facilities',
        minzoom: 8,
        filter: downstream,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 10,
          'text-font': textFont,
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.2 },
      },
    },
    // --- Surface facilities (icons by type) --------------------------------
    {
      group: 'facilities',
      layer: {
        id: 'facilities-halo',
        type: 'circle',
        source: 'facilities',
        filter: surface,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 8, 10, 15] as unknown as ExpressionSpecification,
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': selected(3, hover(2, 0)),
        },
      },
    },
    {
      group: 'facilities',
      layer: {
        id: 'facilities-icon',
        type: 'symbol',
        source: 'facilities',
        filter: surface,
        layout: {
          'icon-image': ['concat', 'fc-', ['get', 'category'], ['case', ['get', 'processing'], '-p', '']] as unknown as ExpressionSpecification,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 4, 0.55, 8, 0.85, 11, 1.1] as unknown as ExpressionSpecification,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['case', ['get', 'processing'], 0, 1] as unknown as ExpressionSpecification,
        },
        paint: { 'icon-opacity': ['case', ['get', 'active'], 1, 0.4] as unknown as ExpressionSpecification },
      },
    },
    // while hubs are shown the field names are small and give way to the hubs' (drawn, and so placed, before them)
    ...(clustered && production
      ? [
          {
            group: 'fields' as const,
            layer: {
              id: 'fields-label-far',
              type: 'symbol',
              source: 'fieldpoints',
              minzoom: 5.5,
              maxzoom: CLUSTER_UNTIL,
              // producers are named with their hub
              filter: ['all', fields, partsLate, ['<=', ['to-number', ['get', 'oe12'], 0], 3]] as unknown as ExpressionSpecification,
              layout: { 'text-field': ['get', 'name'], 'text-size': 10, 'text-font': textFont, 'text-max-width': 8, 'symbol-sort-key': largestFirst },
              paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.5 },
            } as LayerSpecification,
          },
        ]
      : []),
    // --- Production bubbles merged per hub (zoomed out) ------------------------------------------------
    ...(clustered
      ? [
          {
            group: 'bubbles' as const,
            layer: {
              id: 'clusters-circle',
              type: 'circle',
              source: 'prodclusters',
              maxzoom: CLUSTER_UNTIL,
              filter: ['>', ['coalesce', ['get', 'oe12'], 0], 0],
              layout: { 'circle-sort-key': ['-', 0, ['get', 'oe12']] },
              paint: {
                'circle-radius': hubRadius(),
                'circle-color': match('hc', HC_COLORS, HC_FALLBACK),
                'circle-opacity': hover(1, 0.9),
                'circle-stroke-color': hover('#ffffff', markEdge),
                'circle-stroke-width': 1.5,
              },
            } as LayerSpecification,
          },
          {
            group: 'bubbles' as const,
            layer: {
              id: 'clusters-label',
              type: 'symbol',
              source: 'prodclusters',
              maxzoom: CLUSTER_UNTIL,
              minzoom: 2.5,
              // the biggest hubs first, more as you zoom in
              filter: ['any', ['>', ['get', 'oe12'], 40], ['all', ['>=', ['zoom'], 3.5], ['>', ['get', 'oe12'], 12]], ['all', ['>=', ['zoom'], 4.5], ['>', ['get', 'oe12'], 3]]],
              layout: {
                'text-field': [
                  'concat',
                  ['get', 'name'],
                  ['case', ['>', ['get', 'n'], 1], ['concat', ' + ', ['to-string', ['-', ['get', 'n'], 1]]], ''],
                  '\n',
                  productionText(),
                ],
                'text-size': HUB_TEXT,
                'text-font': textFont,
                'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
                'text-radial-offset': hubLabelOffset(),
                'text-justify': 'auto',
                'symbol-sort-key': largestFirst,
              },
              paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.4 },
            } as LayerSpecification,
          },
        ]
      : []),
    // --- Production bubbles (field label points) ---------------------------
    {
      group: 'bubbles',
      layer: {
        id: 'bubbles-circle',
        type: 'circle',
        source: 'fieldpoints',
        ...(clustered ? { minzoom: CLUSTER_UNTIL } : {}),
        filter: [
          'all',
          ['>', ['coalesce', ['get', 'oe12'], 0], 0],
          minValue('oe12', state.minProductionKboed / 17.23),
          minValue('areaKm2', state.minAreaKm2),
          hcFilter(state),
          // the field's outline takes over from the circle; a part of a field without one gets a dot to click
          company
            ? ['all']
            : ['case', isPart, ['all', ['>=', ['zoom'], PART_LABELS_FROM], ['<=', ['to-number', ['get', 'areaKm2'], 0], 0]], circleShown()],
        ] as unknown as ExpressionSpecification,
        layout: { 'circle-sort-key': ['-', 0, ['get', 'oe12']] as unknown as ExpressionSpecification },
        paint: {
          // area ∝ production (or equity production when a company is in focus)
          'circle-radius': fieldRadius(company
            ? ['*', ['get', 'oe12'], ['/', ['to-number', ['feature-state', 'cshare'], 0], 100]]
            : ['case', isPart, 2, ['get', 'oe12']]),
          'circle-color': match('hc', HC_COLORS, HC_FALLBACK),
          'circle-opacity': hover(1, 0.9),
          'circle-stroke-color': selected('#ffffff', hover('#ffffff', markEdge)),
          'circle-stroke-width': selected(3, 1.5),
        },
      },
    },
    {
      group: 'bubbles',
      layer: {
        id: 'bubbles-label',
        type: 'symbol',
        source: 'fieldpoints',
        minzoom: clustered ? CLUSTER_UNTIL : 4.5,
        // from zoom 5.5 fields-label carries name and kboe/d (without the fields layer this one goes on)
        ...(state.visible.fields ? { maxzoom: Math.max(5.5, clustered ? CLUSTER_UNTIL : 4.5) } : {}),
        filter: [
          'all',
          ['>', ['coalesce', ['get', 'oe12'], 0], 3],
          minValue('oe12', state.minProductionKboed / 17.23),
          minValue('areaKm2', state.minAreaKm2),
          hcFilter(state),
          partsLate,
        ] as unknown as ExpressionSpecification,
        layout: { ...productionLabel, 'text-optional': true } as SymbolLayerSpecification['layout'],
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.4 },
      },
    },
    // --- CO₂ storage markers: a circle where it is stored, filled = storing, hollow = permitted; a diamond where it is
    // pumped into an oil field; exploration areas have none ------------------------------------------------
    {
      group: 'storage',
      layer: {
        id: 'storage-recovery-marker',
        type: 'symbol',
        source: 'storagepoints',
        filter: recovery,
        layout: {
          'icon-image': RECOVERY_ICON,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.58, 6, 1.02],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          // the most CO₂ on top
          'symbol-sort-key': ['coalesce', ['get', 'latest'], 0] as unknown as ExpressionSpecification,
        },
        paint: {
          'icon-color': STORAGE_COLOR,
          // hovered or selected: its own colour, so that it grows as the circles do
          'icon-halo-color': selected(STORAGE_COLOR, hover(STORAGE_COLOR, markEdge)),
          'icon-halo-width': selected(2.5, hover(1.8, 1.2)),
        },
      },
    },
    {
      group: 'storage',
      layer: {
        id: 'storage-marker',
        type: 'circle',
        source: 'storagepoints',
        filter: ['all', ['!', exploring], ['!', recovery]] as unknown as ExpressionSpecification,
        layout: { 'circle-sort-key': ['case', ['==', ['get', 'stage'], 'Storing'], 1, 0] as unknown as ExpressionSpecification },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, selected(6, hover(5, 3.5)), 6, selected(9, hover(8, 6.5))] as unknown as ExpressionSpecification,
          'circle-color': ['case', ['==', ['get', 'stage'], 'Storing'], STORAGE_COLOR, markEdge] as unknown as ExpressionSpecification,
          'circle-stroke-color': ['case', ['==', ['get', 'stage'], 'Storing'], markEdge, STORAGE_COLOR] as unknown as ExpressionSpecification,
          'circle-stroke-width': ['case', ['==', ['get', 'stage'], 'Storing'], 1.5, 2.5] as unknown as ExpressionSpecification,
        },
      },
    },
    {
      group: 'storage',
      layer: {
        id: 'storage-label',
        type: 'symbol',
        source: 'storagepoints',
        minzoom: ZOOM_RUNGS.near,
        // licence numbers of exploration areas only when close
        filter: ['any', ['!', exploring], ['>=', ['zoom'], ZOOM_RUNGS.closest]] as unknown as ExpressionSpecification,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11.5,
          'text-font': textFont,
          'text-max-width': 9,
          'text-anchor': 'top',
          'text-offset': [0, 0.8],
          'symbol-sort-key': ['match', ['get', 'stage'], 'Storing', 0, 'Oil recovery', 1, 'Permitted', 2, 3] as unknown as ExpressionSpecification,
        },
        paint: { 'text-color': dark ? '#5eead4' : '#115e59', 'text-halo-color': halo, 'text-halo-width': 1.4 },
      },
    },
    // --- The selected pipeline: drawn once more, thick, above everything but the names (MapView sets the filter)
    ...PIPE_HIGHLIGHT.map(({ id, extra, blur, opacity, casing }) => ({
      group: state.visible.pipelines ? ('pipelines' as const) : ('storage' as const),
      layer: {
        id,
        type: 'line',
        source: 'pipelines',
        filter: NO_PIPE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': casing ? (dark ? '#ffffff' : '#15181f') : match('medium', PIPE_COLORS, '#cbd5e1'),
          'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.8 + extra, 8, 3.2 + extra, 13, 6 + extra] as unknown as ExpressionSpecification,
          'line-blur': blur,
          'line-opacity': opacity,
        },
      } as LayerSpecification,
    })),
    // --- Labels on top ----------------------------------------------------
    {
      group: 'facilities',
      layer: {
        id: 'facilities-label',
        type: 'symbol',
        source: 'facilities',
        minzoom: 7.5,
        // a platform named like its field ("EDVARD GRIEG" on Edvard Grieg) is labelled once, by the field
        filter: state.visible.fields
          ? (['all', surface, ['!', ['to-boolean', ['get', 'same']]]] as unknown as ExpressionSpecification)
          : surface,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 10.5,
          'text-font': textFont,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.2 },
      },
    },
    // field names last: placed first, so a platform's name gives way to its field's
    {
      group: 'fields',
      layer: {
        id: 'fields-label',
        type: 'symbol',
        // one point per field: a polygon is labelled once in every tile it crosses
        source: 'fieldpoints',
        minzoom: clustered && production ? CLUSTER_UNTIL : 5.5,
        filter: ['all', fields, partsLate] as unknown as ExpressionSpecification,
        // with production on, big producers carry their output and the largest names win the space
        layout: (production
          ? productionLabel
          : { 'text-field': ['get', 'name'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5.5, 10, 9, 14], 'text-font': textFont, 'text-max-width': 8 }) as SymbolLayerSpecification['layout'],
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.5 },
      },
    },
  ];
  // Emissions: the fields are only a faint background – no names competing with the flares
  return state.fieldColor === 'faint' ? specs.filter((s) => !s.layer.id.startsWith('fields-label')) : specs;
}

/**
 * The zoom ladder: what appears where, the same in every lens. World (below `region`): basin bubbles;
 * region: fields, production, trunk pipelines; near: platforms and plants; closest: wells, subsea, licences.
 */
export const ZOOM_RUNGS = { region: 3, near: 4, closest: 7 } as const;
