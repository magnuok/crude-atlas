/**
 * Finds fields whose marker is far from the platforms, flares and plants that carry the field's name – the sign of a
 * wrong position in the field's source. Runs in scripts/check-data.mjs at every refresh, over every source of fields and
 * sites; what it finds is looked at by hand and goes into scripts/gemPlaces.mjs: PLACES (moved) or KEPT (left as it is).
 */
import { distKm } from './lib.mjs';

/** words that say what a thing is, not what it is called */
const GENERIC = new Set('al el the and a of oil gas field fields oilfield flaring terminal platform plant station facility wellhead well complex asset project production'.split(' '));
const nameKey = (s) =>
  String(s ?? '').replace(/\([^)]*\)/g, ' ').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .split(/[^\p{L}\p{N}]+/u).filter((w) => w && !GENERIC.has(w)).join(' ');
const middle = ([x1, y1, x2, y2]) => [(x1 + x2) / 2, (y1 + y2) / 2];
const isPoint = ([x1, y1, x2, y2]) => x1 === x2 && y1 === y2;

/**
 * @param {{ fields: any[], sites: any[], reviewed?: Record<string, string> }} world  fields { id, name, country, box },
 *   sites { name, country, box }; box = [west, south, east, north]. Only fields that are a point: outlines are drawn from maps.
 * @returns {{ id: string, name: string, km: number, site: string, at: number[] }[]} furthest first; sites of one name that
 *   lie more than `spreadKm` apart say nothing and are left out, and so are the countries in `skip`
 */
export function farFromNamesakes({ fields, sites, reviewed = {} }, { minKm = 40, spreadKm = 30, skip = [] } = {}) {
  const byName = new Map();
  for (const s of sites) {
    const name = nameKey(s.name);
    if (name.length < 4 || !s.country) continue;
    const key = `${s.country}|${name}`;
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push({ name: s.name, at: middle(s.box) });
  }
  const found = [];
  for (const f of fields) {
    if (!isPoint(f.box) || f.id in reviewed || skip.includes(f.country)) continue;
    const same = byName.get(`${f.country}|${nameKey(f.name)}`);
    if (!same || same.some((a) => distKm(a.at, same[0].at) > spreadKm)) continue;
    const near = same.map((s) => ({ ...s, km: Math.round(distKm(middle(f.box), s.at)) })).sort((a, b) => a.km - b.km)[0];
    if (near.km > minKm) found.push({ id: f.id, name: f.name, km: near.km, site: near.name, at: near.at });
  }
  return found.sort((a, b) => b.km - a.km);
}
