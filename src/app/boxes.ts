import { REGIONS, regionById } from '../config/regions';
import { arcsBox, drawnScope, shownArcs, tradeArcs, tradeRegion, type TradeScope } from '../lib/tradeCore.ts';
import type { TradeFile, WorldFuel } from '../types';

export type Box = [number, number, number, number];
/** Where the map is told to go; `key` makes the same place a new request. A point can come with a zoom. */
export type FlyTo = { bbox: Box; key: number; zoom?: number; instant?: boolean };

const WORLD_BBOX: [number, number, number, number] = [-170, -55, 180, 75];
/**
 * A portrait phone cannot show the whole world: the map never zooms out further than the world's height, and
 * fitting WORLD_BBOX centred it on 0°, cut the Americas and filled the bottom with Antarctica. Phones start
 * a little closer, from the Americas to the Gulf, further north (a point with a zoom, as flyTo takes it).
 */
export const PHONE_WORLD = { center: [-32, 22] as [number, number], zoom: 0.45 };
export const phonePortrait = () => window.innerWidth <= 800 && window.innerHeight > window.innerWidth;
export const worldBbox = (): [number, number, number, number] =>
  phonePortrait() ? [PHONE_WORLD.center[0], PHONE_WORLD.center[1], PHONE_WORLD.center[0], PHONE_WORLD.center[1]] : WORLD_BBOX;
/** "Show the whole world" as a flyTo target */
export const worldFly = () => ({ bbox: worldBbox(), key: Date.now(), ...(phonePortrait() ? { zoom: PHONE_WORLD.zoom } : {}) });
/** The trade view's world: on a phone from Africa to Japan, where the largest flows are. */
export const tradeWorldFly = (): FlyTo => (phonePortrait() ? { bbox: [66, 22, 66, 22], key: Date.now(), zoom: PHONE_WORLD.zoom } : worldFly());
/** A step of the trade view: the flows it draws in view. A phone cannot hold flows across the world: there the region or country in the middle. */
export function tradeFly(trade: TradeFile, fuel: WorldFuel, wanted: TradeScope, all: boolean): FlyTo {
  const scope = drawnScope(trade, fuel, wanted);
  const arcs = shownArcs(tradeArcs(trade, fuel, scope), all);
  if (scope.kind === 'world' || !arcs.length) return tradeWorldFly();
  const own = scope.kind === 'region' ? tradeRegion(scope.id) : [arcs[0].from, arcs[0].to].find((e) => e.id === scope.code)!;
  const box = arcsBox(arcs, own.lon)!;
  const width = box[2] - box[0];
  if (phonePortrait() && width > 120) return { bbox: [own.lon, 25, own.lon, 25], key: Date.now(), zoom: PHONE_WORLD.zoom + 0.35 };
  return width > 300 ? tradeWorldFly() : { bbox: box, key: Date.now() };
}
export const ALL_REGION_IDS = REGIONS.filter((r) => r.available).map((r) => r.id);

/** Region of a feature id ("no-field-43506" → "no"); OGIM / flaring ids carry no region. */
export const regionOfId = (id: string) => {
  const r = id.split('-')[0];
  return ALL_REGION_IDS.includes(r) ? r : null;
};

/** Where the map starts without a #map= position: old ?region= links frame those regions, else the world. */
export function startBounds(params: URLSearchParams): [number, number, number, number] {
  const requested = (params.get('region') ?? '').split(',').filter((id) => ALL_REGION_IDS.includes(id));
  if (!requested.length) return worldBbox();
  return requested.map((id) => regionById(id).bbox).reduce((b, r) => [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])]);
}

export function bbox(g: GeoJSON.Geometry): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  if (g.type === 'GeometryCollection') g.geometries.forEach((x) => walk('coordinates' in x ? x.coordinates : []));
  else walk(g.coordinates);
  return [w, s, e, n];
}

/** The box around most of `boxes` – the outer 3 % on each side left out, so a far-off outlier doesn't count. */
export function coreBox(boxes: [number, number, number, number][]): [number, number, number, number] | null {
  if (!boxes.length) return null;
  const q = (i: number, p: number) => {
    const v = boxes.map((b) => b[i]).sort((a, b) => a - b);
    return v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))];
  };
  return [q(0, 0.03), q(1, 0.03), q(2, 0.97), q(3, 0.97)];
}

/** Bounding box of a circle of `km` around a point. */
export function circleBbox(lon: number, lat: number, km: number): [number, number, number, number] {
  const dLat = km / 110.574;
  const dLon = km / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

/** Region id → the short name of its source (Sodir, NSTA …), for the place's data line. */
export const REGION_SOURCES: Record<string, string> = Object.fromEntries(ALL_REGION_IDS.map((id) => [id, regionById(id).sourceShort ?? id]));
