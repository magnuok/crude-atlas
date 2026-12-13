/**
 * The panel's place: Whole world, a country (c:XX), a basin (b:id) or a map area (view + snapshot box).
 * What it is called, which rows it counts, what its numbers rest on, and the companies within it.
 * Plain JS (tested with node --test); types in placeCore.d.mts.
 */
import { inWhere } from './browseCore.mjs';

/** Regions whose company numbers come from the authorities' own field and licence data (not GEM estimates). */
export const REPORTED_REGIONS = ['no', 'uk', 'dk', 'br', 'gom'];

/** The rows of a place; the world is every row. */
export function placeRows(rows, place) {
  if (!place || place.where === 'world') return rows;
  return rows.filter((r) => inWhere(r, place.where, place.viewBox));
}

/** Countries of a map area, by production of its fields: the top three by code, and how many more. */
export function areaCountries(fields, box) {
  const by = new Map();
  for (const f of placeRows(fields, { where: 'view', viewBox: box })) {
    if (!f.country) continue;
    by.set(f.country, (by.get(f.country) ?? 0) + (Number(f.oe12) || 0));
  }
  const codes = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  return { names: codes.slice(0, 3), more: Math.max(0, codes.length - 3) };
}

/** "Whole world", "Norway", "North Sea", "Map area · Norway, United Kingdom +2" */
export function placeLabel(place, { countryName, basinName, area }) {
  const w = place?.where ?? 'world';
  if (w.startsWith('c:')) return countryName(w.slice(2));
  if (w.startsWith('b:')) return basinName(w.slice(2));
  if (w === 'view') {
    if (!area?.names.length) return 'Map area';
    return `Map area · ${area.names.map(countryName).join(', ')}${area.more ? ` +${area.more}` : ''}`;
  }
  return 'Whole world';
}

/** What a place's numbers rest on: the authorities' reported data, GEM estimates or both. */
export function dataBasis(regionIds, sources) {
  const ids = [...new Set(regionIds)];
  const reported = ids.filter((id) => REPORTED_REGIONS.includes(id));
  if (reported.length && reported.length === ids.length) {
    return { kind: 'reported', text: `Reported data: ${[...new Set(reported.map((id) => sources[id] ?? id))].join(', ')}` };
  }
  if (!reported.length) return { kind: 'estimates', text: 'Estimates (GEM) – not company-reported' };
  return { kind: 'mixed', text: 'Reported where available, estimates elsewhere' };
}

/** Net reserves exist for the Norwegian shelf only (Sodir): every field of the place must be Norwegian. */
export function reservesAvailable(fields) {
  return fields.length > 0 && fields.every((f) => f.region === 'no');
}

/**
 * Companies' equity and operated production in a place. `fields` null = the world: the companies' totals.
 * Reserves are only reported per company for the whole Norwegian shelf, so a company in the place carries its
 * shelf total (shown only where the place is Norway – see metricsFor).
 */
export function companiesInPlace(companies, fields) {
  if (!fields) {
    return companies
      .map((c) => ({ c, equity: c.equity12, operated: c.operated12, n: c.fields.length, reserves: c.remainingNet }))
      .filter((x) => x.equity > 0 || x.operated > 0 || x.reserves > 0);
  }
  const inPlace = new Set(fields.map((f) => f.id));
  const out = [];
  for (const c of companies) {
    let equity = 0, operated = 0, n = 0;
    for (const f of c.fields) {
      if (!inPlace.has(f.id)) continue;
      n++;
      equity += (f.share / 100) * f.oe12;
      if (f.operator) operated += f.oe12;
    }
    if (n > 0 && (equity > 0 || operated > 0 || c.remainingNet > 0)) out.push({ c, equity, operated, n, reserves: c.remainingNet });
  }
  return out;
}

/**
 * The company measures a place can rank by. Net reserves are reported per company for the whole Norwegian
 * shelf only (Sodir), so they are offered for Norway – never for the world, a basin or a map area, where a
 * shelf total would read as the place's own.
 */
export function metricsFor(where, fields) {
  const base = ['equity12', 'operated12'];
  return where === 'c:NO' && fields && reservesAvailable(fields) ? [...base, 'remainingNet'] : base;
}
