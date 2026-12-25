/**
 * The browse index (tiles/lookup/browse.json): one compact row per named field, discovery, facility of a
 * browsable type and pipeline of every region – what the Explore lists rank, filter by place and sort
 * (shared/browseCore.ts). Loaded only when a list is opened, so it carries just what a list row shows.
 */
import { basinOf } from './basins.mjs';
import { groupOf } from '../shared/companyGroups.ts';
import { niceName } from '../shared/names.ts';

/** Facility categories → the types of the Explore lists; other categories (subsea, compressors …) are not listed. */
export const FACILITY_TYPE = { floater: 'ships', ship: 'ships', fixed: 'platforms', onshore: 'onshore', lng: 'lng', refinery: 'refinery', terminal: 'terminal', gasplant: 'gasplant' };

const COLS = {
  fields: ['id', 'name', 'region', 'country', 'basin', 'hc', 'status', 'oe12', 'start', 'disc', 'op', 'lon', 'lat'],
  discoveries: ['id', 'name', 'region', 'country', 'basin', 'hc', 'disc', 'lon', 'lat'],
  facilities: ['id', 'name', 'region', 'country', 'basin', 'type', 'cap', 'start', 'active', 'lon', 'lat'],
  pipelines: ['id', 'name', 'region', 'country', 'medium', 'dim', 'km', 'phase', 'start', 'lon', 'lat'],
};
const KIND = { field: 'fields', discovery: 'discoveries', facility: 'facilities', pipeline: 'pipelines' };
const GENERIC_NAME = /^(Flare site|Segment \d|Platform [A-Z]{2}-\d)/;

const r2 = (v) => Math.round(v * 100) / 100;
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
/** "1999", "1999-05-01", 1999 → 1999 */
const year = (v) => {
  const m = /^(\d{4})/.exec(String(v ?? ''));
  return m ? Number(m[1]) : null;
};
const operator = (v) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s && !/^(unknown|--|n\/a)\b/i.test(s) ? groupOf(s).name : '';
};

/** One feature (lookup properties + bbox) → its browse row, or null when it is not listed. */
export function browseRecord(p, b) {
  const kind = KIND[p.kind];
  const name = String(p.name ?? '').trim();
  if (!kind || !name || GENERIC_NAME.test(name) || /SATELLITE-DETECTED/i.test(String(p.type ?? '')) || p.sup) return null;
  const type = kind === 'facilities' ? FACILITY_TYPE[p.category] : undefined;
  if (kind === 'facilities' && !type) return null;
  const lon = r2((b[0] + b[2]) / 2);
  const lat = r2((b[1] + b[3]) / 2);
  const basin = basinOf(p.region, lon, lat, p.country)?.id ?? '';
  const base = { id: p.id, name: niceName(name), region: p.region ?? '', country: p.country ?? '', lon, lat };
  const row =
    kind === 'fields' ? { ...base, basin, hc: p.hc ?? '', status: p.status ?? '', oe12: num(p.oe12) ?? 0, start: year(p.startYear), disc: year(p.discoveryYear), op: operator(p.operator) }
      : kind === 'discoveries' ? { ...base, basin, hc: p.hc ?? '', disc: year(p.discoveryYear) }
        : kind === 'facilities' ? { ...base, basin, type, cap: num(p.cap), start: year(p.startup ?? p.startYear), active: p.active === false ? 0 : 1 }
          : { ...base, medium: p.medium ?? '', dim: num(p.dimension), km: num(p.lengthKm), phase: p.phase ?? '', start: year(p.startYear ?? p.startup) };
  return { kind, row };
}

/** All rows as column arrays; parts of other fields (`subunits`) are left out of the field rows, as in the basin sums. */
export function buildBrowse(records, subunits) {
  const out = { cols: COLS, fields: [], discoveries: [], facilities: [], pipelines: [] };
  for (const r of records) {
    if (!r || (r.kind === 'fields' && subunits.has(r.row.id))) continue;
    out[r.kind].push(COLS[r.kind].map((c) => r.row[c] ?? null));
  }
  return out;
}
