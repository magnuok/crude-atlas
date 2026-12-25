/**
 * When the selected object gets a marker of its own on the map: once it is too small to see, or not drawn at all.
 * Tests in scripts/marker.test.mjs; drawn by selectionMarker.ts.
 */
import type { FeatureKind } from '../types';

export type LonLat = [number, number];
export type GeoBox = [number, number, number, number];

/** An area or line smaller than this on its longest side is only a speck. */
const MIN_PX = 28;
/** Points hand over where the overview of the basins starts (basins.ts BASIN_UNTIL). */
const POINTS_FROM = 4;

/** The layers that draw an object of each kind: as an area or a line, and as a point (rings and names do not count). */
export const DRAWN_LAYERS: Record<FeatureKind, { area: string[]; point: string[] }> = {
  field: { area: ['fields-fill'], point: ['bubbles-circle'] },
  discovery: { area: ['discoveries-fill'], point: [] },
  facility: { area: [], point: ['facilities-icon', 'downstream-icon', 'subsea-icon'] },
  pipeline: { area: ['pipelines-selected-line'], point: [] },
  wellbore: { area: [], point: ['wellbores-circle'] },
  licence: { area: ['licences-fill'], point: [] },
  flare: { area: [], point: ['flaring-circle'] },
  emission: { area: [], point: ['emissions-circle'] },
  storage: { area: ['storage-sites-fill', 'storage-exploring-fill'], point: ['storage-marker', 'storage-recovery-marker'] },
  vessel: { area: [], point: ['ais-vessels-icon'] },
};

/** `px`: its longest side on the screen; `area` / `point`: the map draws it that way now. */
export function needsMarker({ zoom, px, area, point }: { zoom: number; px: number; area: boolean; point: boolean }): boolean {
  if (area && px >= MIN_PX) return false;
  return !(point && zoom >= POINTS_FROM);
}

const mercatorY = (lat: number) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

/** The longest side of a box in screen px (MapLibre: the world is 512 px wide at zoom 0). */
export function boxPx([w, s, e, n]: GeoBox, zoom: number): number {
  return Math.max((e - w) / 360, mercatorY(s) - mercatorY(n)) * 512 * 2 ** zoom;
}

/** Some objects come without a position in the source data: a box of nulls. */
export const hasPosition = (box: readonly (number | null)[] | null | undefined): box is GeoBox => !!box && box.every((v) => Number.isFinite(v));

/** A box as a geometry; an empty one without a position. */
export function boxGeometry(box: readonly (number | null)[]): GeoJSON.Geometry {
  if (!hasPosition(box)) return { type: 'GeometryCollection', geometries: [] };
  const [w, s, e, n] = box;
  return w === e && s === n
    ? { type: 'Point', coordinates: [w, s] }
    : { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}

/** The middle of a box; null for an object whose source gives no position. */
export function boxCentre(box: readonly (number | null)[] | null): LonLat | null {
  if (!hasPosition(box)) return null;
  const [w, s, e, n] = box;
  return [(w + e) / 2, (s + n) / 2];
}

/** The point on the lines nearest to `to`. */
export function nearestOnLines(lines: number[][][], to: LonLat): LonLat | null {
  let best: LonLat | null = null;
  let d = Infinity;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const dx = line[i][0] - ax, dy = line[i][1] - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, ((to[0] - ax) * dx + (to[1] - ay) * dy) / len2)) : 0;
      const p: LonLat = [ax + t * dx, ay + t * dy];
      const d2 = (p[0] - to[0]) ** 2 + (p[1] - to[1]) ** 2;
      if (d2 < d) { d = d2; best = p; }
    }
  }
  return best;
}

/** `lon` in the copy of the world nearest to where the map is centred (the date line). */
export const nearLon = (lon: number, centre: number) => lon + 360 * Math.round((centre - lon) / 360);
