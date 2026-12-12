import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

/**
 * A company or a country in focus: its fields, facilities and pipelines keep their colours, everything else
 * on the map is dimmed to a backdrop (labels outside the focus are hidden so they don't crowd the map).
 */
export type MapFocus =
  | { kind: 'company'; id: string; name: string; fieldIds: string[] }
  | { kind: 'country'; code: string; name: string };

/** Opacity factor for everything outside the focus. */
export const DIM = 0.15;

const lit = (v: unknown) => ['literal', v];

/**
 * True for the features of a source that belong to the focus; `false` when nothing in the source can.
 * Company: fields it holds a share in or operates, facilities it operates or that serve its fields, pipelines
 * it operates (`opg` = operator group and `fid` = served field come from scripts/build-tiles.mjs). Country:
 * everything whose `country` is the country.
 */
export function focusFilter(source: string, focus: MapFocus): ExpressionSpecification | false {
  if (focus.kind === 'country') return ['==', ['coalesce', ['get', 'country'], ''], focus.code] as unknown as ExpressionSpecification;
  const operated = ['==', ['coalesce', ['get', 'opg'], ''], focus.id];
  const fields = lit(focus.fieldIds);
  if (source === 'fields' || source === 'fieldpoints') return ['any', ['in', ['get', 'id'], fields], operated] as unknown as ExpressionSpecification;
  if (source === 'facilities') return ['any', operated, ['in', ['coalesce', ['get', 'fid'], ''], fields]] as unknown as ExpressionSpecification;
  if (source === 'pipelines') return operated as unknown as ExpressionSpecification;
  return false;
}

const OPACITY: Record<string, string[]> = {
  fill: ['fill-opacity'],
  line: ['line-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  symbol: ['icon-opacity', 'text-opacity'],
  heatmap: ['heatmap-opacity'],
};

const isZoom = (v: unknown) => Array.isArray(v) && v[0] === 'zoom';

/**
 * `value` where `inFocus` holds, `value × DIM` elsewhere. Zoom curves must stay at the top of an expression,
 * so the condition goes into each stop. With `inFocus === false` (or a property that takes no data
 * expressions) the value is simply scaled.
 */
export function dimOutside(value: unknown, inFocus: ExpressionSpecification | false): unknown {
  const v = value ?? 1;
  if (Array.isArray(v) && typeof v[0] === 'string' && v[0].startsWith('interpolate') && isZoom(v[2])) {
    return [...v.slice(0, 3), ...v.slice(3).map((x, i) => (i % 2 ? dimOutside(x, inFocus) : x))];
  }
  if (Array.isArray(v) && v[0] === 'step' && isZoom(v[1])) {
    return [...v.slice(0, 2), ...v.slice(2).map((x, i) => (i % 2 ? x : dimOutside(x, inFocus)))];
  }
  if (inFocus === false) return typeof v === 'number' ? v * DIM : ['*', DIM, v];
  return ['case', inFocus, v, typeof v === 'number' ? v * DIM : ['*', DIM, v]];
}

/** A map layer (from layers.ts, before it is pointed at the vector tiles) dimmed outside the focus. */
export function withFocus<T extends LayerSpecification>(layer: T, focus: MapFocus | null): T {
  if (!focus) return layer;
  const source = (layer as { source?: string }).source;
  const props = OPACITY[layer.type];
  if (!source || !props) return layer;
  // heatmap opacity takes no data expressions: the glow is dimmed as a whole
  const f = layer.type === 'heatmap' ? false : focusFilter(source, focus);
  const paint: Record<string, unknown> = { ...(layer as { paint?: Record<string, unknown> }).paint };
  for (const p of props) paint[p] = dimOutside(paint[p], f);
  const out = { ...layer, paint } as T & { filter?: unknown };
  // names of everything else would crowd the map – only the focus keeps its labels
  if (layer.type === 'symbol' && layer.id.endsWith('-label')) {
    const own = (layer as { filter?: unknown }).filter;
    out.filter = f === false ? ['==', 1, 0] : own ? ['all', own, f] : f;
  }
  return out;
}
