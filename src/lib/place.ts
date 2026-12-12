import type { BasinsFile } from '../map/basins';
import type { CountryOutlineProps } from '../types';

type Outlines = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, CountryOutlineProps>;

/** Ray casting: is [lon, lat] inside the ring? */
function inRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPolygon = (lon: number, lat: number, rings: number[][][]) => inRing(lon, lat, rings[0]) && !rings.slice(1).some((h) => inRing(lon, lat, h));

/** The country the point is in, from the map's own country outlines (nothing leaves the device). */
export function countryAt(outlines: Outlines | null, lon: number, lat: number): string | null {
  for (const f of outlines?.features ?? []) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    if (polys.some((p) => inPolygon(lon, lat, p as number[][][]))) return f.properties.name;
  }
  return null;
}

/** The producing basin around the point (its fields' extent, with half a degree to spare). */
export function basinAt(basins: BasinsFile | null, lon: number, lat: number): string | null {
  const pad = 0.5;
  const hit = basins?.basins.find(({ bbox: [w, s, e, n] }) => lon >= w - pad && lon <= e + pad && lat >= s - pad && lat <= n + pad);
  return hit?.name ?? null;
}

/** "Norway · North Sea", "At sea · North Sea", "France" – a name for where you are instead of coordinates */
export function placeName(outlines: Outlines | null, basins: BasinsFile | null, lon: number, lat: number): string | null {
  if (!outlines) return null;
  const country = countryAt(outlines, lon, lat);
  const basin = basinAt(basins, lon, lat);
  return [country ?? 'At sea', basin].filter(Boolean).join(' · ');
}
