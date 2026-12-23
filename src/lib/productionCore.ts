/**
 * How production is drawn on the map (docs/superpowers/specs/2026-12-22-production-marks-design.md): small solid
 * circles for basins, hubs and fields without a visible outline; elsewhere the field's own fill and the size of its
 * name. Map expressions only, so they can be evaluated in scripts/production.test.mjs.
 */
import type { DataDrivenPropertyValueSpecification, ExpressionSpecification } from 'maplibre-gl';

/** An expression put together from parts: MapLibre's own types only know ones written out in full. */
type Parts = unknown[];
const expression = (parts: Parts) => parts as unknown as ExpressionSpecification;

export const KBOED: number = 17.23; // MSm³ o.e./yr → kboe/d

const oe12: ExpressionSpecification = ['to-number', ['get', 'oe12'], 0];
const root: ExpressionSpecification = ['sqrt', oe12];
/** A phase or company asset inside another field: its production is in that field's. */
export const isPart: ExpressionSpecification = ['to-boolean', ['get', 'sub']];
/** Names (and dots) of the parts come in here, where there is room for them. */
export const PART_LABELS_FROM: number = 9;

/** px per √(MSm³ o.e./yr) once zoomed in: Ghawar about 28 px, a 100 kboe/d field 4 */
const FIELD_SCALE = 1.75;
/** the same curve for hubs and fields, so they are the same size where hubs hand over (zoom 7) */
const byProduction = (min: (r: Parts) => Parts, r: Parts) => expression(['interpolate', ['linear'], ['zoom'], ...[[0, 0.5], [3, 1], [5, 1.5], [7, FIELD_SCALE]].flatMap(([z, s]) => [z, min(['*', r, s])])]);

/** A field's circle; `v` = its production, or its net share of a company in focus (0: no circle). */
export const fieldRadius = (v: unknown = oe12): ExpressionSpecification => byProduction((r) => ['case', ['>', v, 0], ['max', 2.2, r], 0], ['sqrt', v]);
/** Neighbouring fields merged (below zoom 7). */
export const hubRadius = (): ExpressionSpecification => byProduction((r) => ['max', 2, r], root);
export const HUB_TEXT: number = 11;
/** A hub's name stands beside its circle (text-radial-offset, ems). */
export const hubLabelOffset = (): ExpressionSpecification => byProduction((r) => ['+', 0.3, ['/', r, HUB_TEXT]], root);

const BASIN_STOPS = [[0, 0.13], [2, 0.17], [4, 0.25]]; // px per √kboe/d
export const basinRadius = (): ExpressionSpecification => expression(['interpolate', ['linear'], ['zoom'], ...BASIN_STOPS.flatMap(([z, s]) => [z, ['*', ['sqrt', ['get', 'kboed']], s]])]);

/**
 * km² of outline that covers as many pixels as the circle of 1 MSm³/yr, at zoom 0 (a quarter per zoom level). At the
 * equator; further north an outline is larger on the screen and could take over a little earlier.
 */
const OUTLINE_KM2 = (Math.PI * FIELD_SCALE ** 2 * (40075.017 / 512) ** 2);
/** zoom may only stand at the top of an expression: one step per zoom level */
const perZoom = (fn: (z: number) => Parts, last = 16) => expression(['step', ['zoom'], ...Array.from({ length: last + 1 }, (_, z) => (z ? [z, fn(z)] : [fn(0)])).flat()]);
const circleAt = (z: number) => ['>', ['*', oe12, OUTLINE_KM2 / 4 ** z], ['to-number', ['get', 'areaKm2'], 0]];
/** True while a field's circle is larger than its outline on the screen – always for fields without an outline. */
export const circleShown = (): ExpressionSpecification => perZoom(circleAt);

/**
 * Opacity of a field's fill: the more it produces the stronger – less so close in, where one field can fill the
 * screen. `wrap` puts e.g. a hover state around each value (zoom must stay outermost).
 */
export const productionFill = (wrap: (v: unknown) => unknown = (v) => v): ExpressionSpecification => {
  const ramp = (...s: number[]) => wrap(['case', isPart, 0.08, ['interpolate', ['linear'], root, 0, s[0], 1, s[1], 3, s[2], 7, s[3], 14, s[4]]]);
  return expression(['interpolate', ['linear'], ['zoom'], 8, ramp(0.16, 0.24, 0.4, 0.6, 0.78), 10.5, ramp(0.14, 0.18, 0.24, 0.32, 0.4)]);
};

/** Name sizes at √production 0, 3, 7 and 16, per zoom. */
const NAME_SIZES: [zoom: number, sizes: number[]][] = [[5.5, [10, 11, 13, 18]], [7, [10, 12, 16, 25]], [9, [13, 14, 18, 26]]];
export const nameSize = (): ExpressionSpecification => expression(['interpolate', ['linear'], ['zoom'], ...NAME_SIZES.flatMap(([z, s]) => [z, ['case', isPart, 10.5, ['interpolate', ['linear'], root, 0, s[0], 3, s[1], 7, s[2], 16, s[3]]]])]);

/** A name stands under its circle, or on the field where the outline has taken over. `always`: every field has one. */
export const markLabelAnchor = (always: boolean = false): DataDrivenPropertyValueSpecification<'top' | 'center'> => (always ? 'top' : (perZoom((z) => ['case', circleAt(z), 'top', 'center']) as DataDrivenPropertyValueSpecification<'top' | 'center'>));
// a little more than the radius in ems of the name: larger names have larger circles
const underCircle: ExpressionSpecification = ['interpolate', ['linear'], root, 0, 0.4, 3, 0.7, 7, 1, 16, 1.45];
export const markLabelOffset = (always: boolean = false): ExpressionSpecification => (always ? underCircle : perZoom((z) => ['case', circleAt(z), underCircle, 0]));

const kboed: ExpressionSpecification = ['round', ['*', oe12, KBOED]];
/** "4.5 Mboe/d" / "764 kboe/d" */
export const productionText = (): ExpressionSpecification => [
  'case', ['>=', kboed, 1000],
  ['concat', ['number-format', ['/', kboed, 1000], { locale: 'en', 'min-fraction-digits': 1, 'max-fraction-digits': 1 }], ' Mboe/d'],
  ['concat', ['to-string', kboed], ' kboe/d'],
];

/** Where circles stand close (the Gulf) each basin has its own side for the name, so it is read with its own circle. */
type Side = 'top' | 'bottom' | 'left' | 'right';
const BASIN_SIDES: Record<string, Side[]> = {
  'basra-kuwait': ['right', 'bottom'],
  zagros: ['left', 'bottom'],
  ghawar: ['right', 'top'],
  southpars: ['left', 'top'],
  'uae-oman': ['top', 'left'],
};
const DEFAULT_SIDES: Side[] = ['top', 'bottom', 'left', 'right'];
export const BASIN_TEXT: [number, number][] = [[0, 10], [2, 11.5], [4, 13]];
const lerp = (stops: number[][], z: number) => {
  const i = Math.max(1, stops.findIndex(([s]) => s >= z));
  const [[z0, a], [z1, b]] = [stops[i - 1], stops[i]];
  return a + ((b - a) * (z - z0)) / (z1 - z0);
};
/** text-variable-anchor-offset of the basin names: beside the circle, in ems. */
export function basinLabelOffsets(basins: { id: string; kboed: number }[]): ExpressionSpecification {
  const sides = (b: { id: string; kboed: number }, z: number) => {
    const d = Math.round(((Math.sqrt(b.kboed) * lerp(BASIN_STOPS, z)) / lerp(BASIN_TEXT, z)) * 100) / 100;
    const at: Record<Side, number[]> = { top: [0, d + 0.25], bottom: [0, -d - 0.25], left: [d + 0.35, 0], right: [-d - 0.35, 0] };
    return ['literal', (BASIN_SIDES[b.id] ?? DEFAULT_SIDES).flatMap((s) => [s, at[s]])];
  };
  const match = (z: number) => ['match', ['get', 'id'], ...basins.flatMap((b) => [b.id, sides(b, z)]), ['literal', ['top', [0, 1]]]];
  return expression(['step', ['zoom'], match(0.5), 1, match(1.5), 2, match(2.5), 3, match(3.5)]);
}
