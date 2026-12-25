import type { ExpressionSpecification, LayerSpecification, Map as MLMap } from 'maplibre-gl';
import type { CountriesFile, CountryOutlineProps, TradeFile, WorldFuel, WorldLayers, WorldMetric } from '../types';
import { TRADE_REGIONS, arcLine, arcMark, drawnScope, flowParts, regionTotals, shownArcs, toMtoe, tradeArcs, volumeText, type TradeEnd, type TradeRegionId, type TradeScope } from '../lib/tradeCore.ts';
import { LABEL_FONT } from './basemap';

/**
 * Global "World energy" layers: a country choropleth (production / consumption / net balance from
 * U.S. EIA) and animated oil & gas trade flows (Energy Institute). They are independent of
 * the selected regions and are only loaded when switched on.
 */
export const WORLD_SOURCES = {
  countries: 'world-countries',
  labels: 'world-country-labels',
  flows: 'world-flows',
  /** one arrowhead with a figure per flow */
  marks: 'world-flow-marks',
  /** the ends of the flows: regions, countries, the source's own sums */
  nodes: 'world-nodes',
} as const;
export const WORLD_INTERACTIVE = ['world-nodes-circle', 'world-flows-hit', 'world-countries-fill'];
/** Every layer id buildWorldLayers can emit – removed before re-adding so toggled-off layers disappear. */
export const WORLD_LAYER_IDS = [
  'world-countries-fill', 'world-countries-line', 'world-countries-label',
  'world-flows-base', 'world-flows-dash', 'world-flows-hit', 'world-flows-mark', 'world-nodes-circle', 'world-nodes-label',
];

/** drawn above the basemap's borders and names */
export const WORLD_ON_TOP = ['world-flows-base', 'world-flows-dash', 'world-flows-hit', 'world-nodes-circle'];

/** Oil green, gas red, per theme: far enough apart in lightness to be told apart without the hue (colour-blind check: ΔE > 8). */
export const FLOW_COLORS = { light: { oil: '#166534', gas: '#f0524a' }, dark: { oil: '#2fb866', gas: '#dc3f3f' } } as const;
export const flowColors = (dark: boolean) => FLOW_COLORS[dark ? 'dark' : 'light'];
/** Diverging ramp for production − consumption (TWh/year): orange = net importer, blue = net exporter */
export const BALANCE_RAMP: [number, string][] = [
  [-4000, '#c2410c'],
  [-1000, '#f97316'],
  [-200, '#fdba74'],
  [0, '#94a3b8'],
  [200, '#7dd3fc'],
  [1000, '#0ea5e9'],
  [4000, '#1d4ed8'],
];
/** Sequential ramp for production or consumption (TWh/year); first stop depends on the basemap */
export const VOLUME_RAMP: [number, string][] = [
  [0, '#1e293b'],
  [50, '#3b0764'],
  [300, '#7e22ce'],
  [1000, '#db2777'],
  [3000, '#f97316'],
  [8000, '#facc15'],
  [20000, '#fef9c3'],
];

export interface CountryFeatureProps extends CountryOutlineProps {
  oilProd: number | null;
  gasProd: number | null;
  oilCons: number | null;
  gasCons: number | null;
  hasOil: boolean;
  hasGas: boolean;
}

/** Joins the Natural Earth outlines with the EIA energy table (both keyed on ISO3). */
export function buildCountriesData(
  outlines: GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, CountryOutlineProps>,
  energy: CountriesFile,
): { polygons: GeoJSON.FeatureCollection; labels: GeoJSON.FeatureCollection } {
  const byCode = new Map(energy.countries.map((c) => [c.code, c]));
  const polygons: GeoJSON.Feature[] = [];
  const labels: GeoJSON.Feature[] = [];
  for (const f of outlines.features) {
    const e = byCode.get(f.properties.code);
    const props: CountryFeatureProps = {
      ...f.properties,
      oilProd: e?.oilProductionTwh ?? null,
      gasProd: e?.gasProductionTwh ?? null,
      oilCons: e?.oilConsumptionTwh ?? null,
      gasCons: e?.gasConsumptionTwh ?? null,
      hasOil: e?.oilProductionTwh != null || e?.oilConsumptionTwh != null,
      hasGas: e?.gasProductionTwh != null || e?.gasConsumptionTwh != null,
    };
    polygons.push({ type: 'Feature', geometry: f.geometry, properties: props });
    labels.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [f.properties.lx, f.properties.ly] }, properties: props });
  }
  return { polygons: { type: 'FeatureCollection', features: polygons }, labels: { type: 'FeatureCollection', features: labels } };
}

export interface FlowFeatureProps {
  id: string;
  name: string;
  /** hover text: "966 Mt oil (2024) · 880 Mt crude oil · 86 Mt oil products" */
  sub: string;
  group: 'oil' | 'gas';
  /** the volume relative to the largest flow drawn (0–1): the width */
  w: number;
  /** the figure beside the arrowhead */
  label: string;
}
export interface NodeFeatureProps {
  id: string;
  name: string;
  label: string;
  sub: string;
  /** ISO3 when the end is a country; '' otherwise */
  code: string;
  region: TradeRegionId;
  kind: 'region' | 'country';
}

const mtoeText = (v: number) => `${Math.round(v).toLocaleString('en')} Mtoe`;
const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });

/** The flows of a step of the trade view – `also`: one more, by its id – with an arrowhead and a figure each, and the places they run between. */
export function buildFlowsData(trade: TradeFile, fuel: WorldFuel, wanted: TradeScope, all: boolean, also?: string | null): { flows: GeoJSON.FeatureCollection; marks: GeoJSON.FeatureCollection; nodes: GeoJSON.FeatureCollection } {
  const scope = drawnScope(trade, fuel, wanted);
  const every = tradeArcs(trade, fuel, scope);
  const main = shownArcs(every, all);
  const arcs = also && !main.some((a) => a.id === also) ? [...main, ...every.filter((a) => a.id === also)] : main;
  const max = arcs[0]?.mtoe || 1;
  const flows: GeoJSON.Feature[] = [], marks: GeoJSON.Feature[] = [];
  const ends = new Map<string, TradeEnd>();
  const lines = new Map<string, number>();
  for (const a of arcs) for (const e of [a.from, a.to]) lines.set(e.id, (lines.get(e.id) ?? 0) + 1);
  // the regions are all there in the world step, also one without a large flow
  if (scope.kind === 'world') for (const r of TRADE_REGIONS) ends.set(`r:${r.id}`, { ...r, id: `r:${r.id}`, region: r.id });
  for (const a of arcs) {
    for (const e of [a.from, a.to]) ends.set(e.id, e);
    const coordinates = arcLine(a.from, a.to, a.group);
    const properties: FlowFeatureProps = {
      id: a.id,
      name: `${a.from.name} → ${a.to.name}`,
      sub: `${volumeText(a)} ${a.group} (${a.year}) · ${flowParts(a)}`,
      group: a.group,
      w: a.mtoe / max,
      label: volumeText(a),
    };
    const { at, angle } = arcMark(coordinates, a.group === 'gas' ? 0.5 : lines.get(a.to.id)! > lines.get(a.from.id)! ? 0.38 : 0.62);
    // thick lines first, so thin ones stay visible on top
    flows.push({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties });
    marks.push({ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties: { ...properties, angle } });
  }
  const totals = regionTotals(trade, fuel);
  const nodes = [...ends.values()].map((e): GeoJSON.Feature => {
    const whole = e.id.startsWith('r:');
    const t = totals.get(e.region)!;
    const properties: NodeFeatureProps = {
      id: e.id,
      name: e.name,
      label: whole && scope.kind === 'world' && t.inside >= 0.5 ? `${mtoeText(t.inside)} inside` : '',
      sub: whole
        ? `sells ${mtoeText(t.out)} to other regions · buys ${mtoeText(t.in)} · ${mtoeText(t.inside)} traded inside the region · click for its countries`
        : e.code ? 'click for its trade' : 'a sum in the source, not one country · click for the region',
      code: e.code ?? '',
      region: e.region,
      kind: whole ? 'region' : 'country',
    };
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [e.lon, e.lat] }, properties };
  });
  return { flows: collection(flows), marks: collection(marks), nodes: collection(nodes) };
}

const num = (prop: string): ExpressionSpecification => ['coalesce', ['get', prop], 0] as unknown as ExpressionSpecification;
const fuelSum = (fuel: WorldFuel, oil: string, gas: string): ExpressionSpecification =>
  (fuel === 'oil' ? num(oil) : fuel === 'gas' ? num(gas) : ['+', num(oil), num(gas)]) as unknown as ExpressionSpecification;

/** TWh/year expression for the selected metric and fuel. */
export function countryValueExpr(metric: WorldMetric, fuel: WorldFuel): ExpressionSpecification {
  const prod = fuelSum(fuel, 'oilProd', 'gasProd');
  const cons = fuelSum(fuel, 'oilCons', 'gasCons');
  if (metric === 'production') return prod;
  if (metric === 'consumption') return cons;
  return ['-', prod, cons] as unknown as ExpressionSpecification;
}
const hasData = (fuel: WorldFuel): ExpressionSpecification =>
  (fuel === 'oil' ? ['get', 'hasOil'] : fuel === 'gas' ? ['get', 'hasGas'] : ['any', ['get', 'hasOil'], ['get', 'hasGas']]) as unknown as ExpressionSpecification;

const hover = (a: unknown, b: unknown) => ['case', ['boolean', ['feature-state', 'hover'], false], a, b] as unknown as ExpressionSpecification;
const selected = (a: unknown, b: unknown) => ['case', ['boolean', ['feature-state', 'selected'], false], a, b] as unknown as ExpressionSpecification;
/** a flow lit up from the panel or the pointer, one that steps back for the kept one, or neither */
const flowState = (lit: unknown, dim: unknown, rest: unknown) =>
  ['case', ['any', ['boolean', ['feature-state', 'lit'], false], ['boolean', ['feature-state', 'hover'], false]], lit, ['boolean', ['feature-state', 'dim'], false], dim, rest] as unknown as ExpressionSpecification;
const textFont = LABEL_FONT;

/** Dash patterns cycled each frame to make the flow direction visible (MapLibre "animate a line" technique). */
export const DASH_SEQUENCE: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
];

/** px per zoom for the largest flow of the step; the others in proportion, down to a line that can still be seen */
const FLOW_PX: [zoom: number, max: number, min: number][] = [[0, 14, 1.4], [1.5, 22, 2], [4, 28, 2.4]];
const flowPx = (fn: (px: unknown[]) => unknown): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...FLOW_PX.flatMap(([z, max, min]) => [z, fn(['max', min, ['*', ['get', 'w'], max]])])] as unknown as ExpressionSpecification;

/** Where a figure may stand beside its arrowhead, the first that is free: anchor and distance (ems) in turn. */
const SIDES: Record<string, [number, number]> = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] };
const figureSides = (order: string[], ems: number) => order.flatMap((side) => [side, SIDES[side].map((v) => v * ems)]);

export function buildWorldLayers(state: WorldLayers, dark: boolean): LayerSpecification[] {
  const text = dark ? '#e2e8f0' : '#1e293b';
  const halo = dark ? '#0b1020' : '#ffffff';
  const value = countryValueExpr(state.metric, state.fuel);
  const ramp: [number, string][] =
    state.metric === 'balance'
      ? BALANCE_RAMP.map(([v, c]) => (v === 0 ? [v, dark ? '#475569' : '#cbd5e1'] : [v, c]))
      : VOLUME_RAMP.map(([v, c], i) => (i === 0 && !dark ? [v, '#e2e8f0'] : [v, c]));
  const layers: LayerSpecification[] = [];

  if (state.countries) {
    layers.push(
      {
        id: 'world-countries-fill',
        type: 'fill',
        source: WORLD_SOURCES.countries,
        filter: hasData(state.fuel),
        paint: {
          'fill-color': ['interpolate', ['linear'], value, ...ramp.flat()] as unknown as ExpressionSpecification,
          // under the flows the countries are the background
          'fill-opacity': state.flows ? hover(0.55, 0.28) : hover(0.75, 0.45),
        },
      },
      {
        id: 'world-countries-line',
        type: 'line',
        source: WORLD_SOURCES.countries,
        paint: {
          'line-color': selected('#ffffff', dark ? 'rgba(226,232,240,0.35)' : 'rgba(15,23,42,0.35)'),
          'line-width': selected(2.5, hover(1.6, 0.5)),
        },
      },
      {
        id: 'world-countries-label',
        type: 'symbol',
        source: WORLD_SOURCES.labels,
        // under the flows their own names come first
        minzoom: state.flows ? 3.5 : 2,
        filter: ['all', hasData(state.fuel), ['>', ['abs', value], 300]] as unknown as ExpressionSpecification,
        layout: {
          'text-field': [
            'concat',
            ['get', 'name'], '\n',
            state.metric === 'balance' ? ['case', ['>', value, 0], '+', ''] : '',
            ['number-format', ['round', ['*', value, toMtoe(1)]], { locale: 'en', 'max-fraction-digits': 0 }], ' Mtoe',
          ] as unknown as ExpressionSpecification,
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 9, 4, 12] as unknown as ExpressionSpecification,
          'text-font': textFont,
          'text-optional': true,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.3 },
      },
    );
  }

  if (state.flows) {
    const colors = flowColors(dark);
    const isRegion = (a: unknown, b: unknown) => ['case', ['==', ['get', 'kind'], 'region'], a, b] as unknown as ExpressionSpecification;
    layers.push(
      {
        id: 'world-flows-base',
        type: 'line',
        source: WORLD_SOURCES.flows,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['match', ['get', 'group'], 'oil', colors.oil, colors.gas] as unknown as ExpressionSpecification, 'line-width': flowPx((px) => px), 'line-opacity': flowState(1, 0.12, 0.78) },
      },
      {
        // moving dashes, from exporter to importer
        id: 'world-flows-dash',
        type: 'line',
        source: WORLD_SOURCES.flows,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': flowPx((px) => ['min', 3, ['*', px, 0.35]]), 'line-opacity': flowState(0.95, 0, 0.6), 'line-dasharray': DASH_SEQUENCE[0] },
      },
      {
        // wide invisible line so thin arcs are easy to hover
        id: 'world-flows-hit',
        type: 'line',
        source: WORLD_SOURCES.flows,
        paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': flowPx((px) => ['max', 12, px]) },
      },
      {
        id: 'world-flows-mark',
        type: 'symbol',
        source: WORLD_SOURCES.marks,
        layout: {
          'symbol-sort-key': ['-', 0, ['get', 'w']] as unknown as ExpressionSpecification,
          'icon-image': ['concat', `flow-arrow-${dark ? 'dark' : 'light'}-`, ['get', 'group']] as unknown as ExpressionSpecification,
          // the arrowhead is wider than its line
          'icon-size': flowPx((px) => ['/', ['+', 9, ['*', px, 1.25]], ARROW_PX]),
          'icon-rotate': ['get', 'angle'] as unknown as ExpressionSpecification,
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'text-field': ['get', 'label'],
          'text-font': textFont,
          'text-size': ['interpolate', ['linear'], ['get', 'w'], 0, 11, 1, 15] as unknown as ExpressionSpecification,
          // gas runs outside oil: its figure goes to the other side, off the oil line; a thick line needs more room
          'text-variable-anchor-offset': ['case', ['==', ['get', 'group'], 'gas'], ['literal', figureSides(['top', 'right', 'left', 'bottom'], 0.7)], ['>', ['get', 'w'], 0.5], ['literal', figureSides(['bottom', 'top', 'left', 'right'], 1.3)], ['literal', figureSides(['bottom', 'top', 'left', 'right'], 0.7)]] as unknown as ExpressionSpecification,
          'text-optional': true,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.6, 'icon-opacity': flowState(1, 0.12, 1), 'text-opacity': flowState(1, 0.12, 1) },
      },
      {
        id: 'world-nodes-circle',
        type: 'circle',
        source: WORLD_SOURCES.nodes,
        paint: {
          'circle-radius': isRegion(9, 4.5),
          'circle-color': hover(dark ? '#f0a73a' : '#b9731b', dark ? '#0b1020' : '#ffffff'),
          'circle-stroke-color': dark ? '#f8fafc' : '#1e293b',
          'circle-stroke-width': isRegion(2.5, 1.5),
        },
      },
      {
        id: 'world-nodes-label',
        type: 'symbol',
        source: WORLD_SOURCES.nodes,
        layout: {
          'symbol-sort-key': isRegion(0, 1),
          'text-field': ['case', ['==', ['get', 'label'], ''], ['get', 'name'], ['format', ['get', 'name'], {}, '\n', {}, ['get', 'label'], { 'font-scale': 0.82 }]] as unknown as ExpressionSpecification,
          'text-size': isRegion(13, 11),
          'text-font': textFont,
          'text-max-width': 9,
          'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
          'text-radial-offset': isRegion(1, 0.7),
          'text-justify': 'auto',
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.8 },
      },
    );
  }
  return layers;
}

const PR = 3;
const ARROW_PX = 18;
/** Arrowhead icons (one per flow colour and theme), drawn pointing right. */
export function addFlowArrowIcons(map: MLMap) {
  for (const [theme, colors] of Object.entries(FLOW_COLORS)) for (const [group, color] of Object.entries(colors)) {
    const id = `flow-arrow-${theme}-${group}`;
    if (map.hasImage(id)) continue;
    const c = document.createElement('canvas');
    c.width = c.height = ARROW_PX * PR;
    const g = c.getContext('2d')!;
    g.scale(PR, PR);
    g.beginPath();
    g.moveTo(3, 2);
    g.lineTo(ARROW_PX - 1.5, ARROW_PX / 2);
    g.lineTo(3, ARROW_PX - 2);
    g.lineTo(6.5, ARROW_PX / 2);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 1.1;
    g.lineJoin = 'round';
    g.strokeStyle = theme === 'dark' ? '#0b1020' : '#ffffff';
    g.stroke();
    map.addImage(id, g.getImageData(0, 0, c.width, c.height), { pixelRatio: PR });
  }
}
