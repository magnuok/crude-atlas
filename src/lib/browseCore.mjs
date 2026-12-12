/**
 * The Explore lists: one list of fields, discoveries, facilities, pipelines, companies, basins or countries,
 * narrowed to a place (Where) and ordered (Sort). Plain JS so the node tests can import it.
 */

export const KINDS = [
  { id: 'fields', label: 'Fields' },
  { id: 'discoveries', label: 'Discoveries' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'pipelines', label: 'Pipelines' },
  { id: 'companies', label: 'Companies' },
  { id: 'basins', label: 'Basins' },
  { id: 'countries', label: 'Countries' },
];

/** Facility types (scripts/browse.mjs FACILITY_TYPE) */
export const FACILITY_TYPES = [
  { id: 'ships', label: 'FPSOs & ships' },
  { id: 'platforms', label: 'Platforms' },
  { id: 'onshore', label: 'Onshore plants' },
  { id: 'lng', label: 'LNG terminals' },
  { id: 'refinery', label: 'Refineries' },
  { id: 'terminal', label: 'Oil terminals' },
  { id: 'gasplant', label: 'Gas plants' },
];

/** Sort keys per kind, the default first; dir −1 = largest / newest first */
export const SORTS = {
  fields: [{ key: 'oe12', label: 'Production', dir: -1 }, { key: 'start', label: 'Newest on stream', dir: -1 }, { key: 'name', label: 'Name', dir: 1 }],
  discoveries: [{ key: 'disc', label: 'Newest', dir: -1 }, { key: 'name', label: 'Name', dir: 1 }],
  facilities: [{ key: 'cap', label: 'Capacity', dir: -1 }, { key: 'start', label: 'Newest', dir: -1 }, { key: 'name', label: 'Name', dir: 1 }],
  pipelines: [{ key: 'km', label: 'Length', dir: -1 }, { key: 'dim', label: 'Diameter', dir: -1 }, { key: 'start', label: 'Newest', dir: -1 }, { key: 'name', label: 'Name', dir: 1 }],
  companies: [{ key: 'equity', label: 'Equity production', dir: -1 }, { key: 'operated', label: 'Operated production', dir: -1 }, { key: 'fields', label: 'Fields', dir: -1 }],
  basins: [{ key: 'kboed', label: 'Production', dir: -1 }, { key: 'name', label: 'Name', dir: 1 }],
  countries: [{ key: 'oe12', label: 'Production', dir: -1 }, { key: 'name', label: 'Name', dir: 1 }],
};

/** The start page's top lists: each a ready-made query */
export const TOP_LISTS = [
  { id: 'largest-fields', label: 'Largest fields', q: { what: 'fields', where: 'world', sort: 'oe12' } },
  { id: 'newest-fields', label: 'Newest on stream', q: { what: 'fields', where: 'world', sort: 'start', filters: { producing: true } } },
  { id: 'newest-discoveries', label: 'Newest discoveries', q: { what: 'discoveries', where: 'world', sort: 'disc' } },
  { id: 'largest-basins', label: 'Largest basins', q: { what: 'basins', where: 'world', sort: 'kboed' } },
  { id: 'largest-lng', label: 'Largest LNG terminals', q: { what: 'facilities', type: 'lng', where: 'world', sort: 'cap' } },
  { id: 'largest-refineries', label: 'Largest refineries', q: { what: 'facilities', type: 'refinery', where: 'world', sort: 'cap' } },
  { id: 'longest-pipelines', label: 'Longest pipelines', q: { what: 'pipelines', where: 'world', sort: 'km', filters: { inService: true } } },
];

/** Column arrays of browse.json → row objects */
export function rowsOf(file, kind) {
  const cols = file?.cols?.[kind];
  if (!cols) return [];
  return (file[kind] ?? []).map((a) => Object.fromEntries(cols.map((c, i) => [c, a[i]])));
}

/** Is the row in the place? `view` uses the snapshot box [w, s, e, n] taken when the list was opened. */
export function inWhere(row, where, viewBox) {
  if (!where || where === 'world') return true;
  if (where.startsWith('c:')) return row.country === where.slice(2);
  if (where.startsWith('b:')) return row.basin === where.slice(2);
  if (where === 'view') {
    if (!viewBox) return true;
    const [w, s, e, n] = viewBox;
    if (row.lat < s || row.lat > n) return false;
    if (e - w >= 360) return true;
    let x = row.lon;
    while (x < w) x += 360;
    while (x > w + 360) x -= 360;
    return x <= e;
  }
  return true;
}

const passes = (row, filters = {}, what) => {
  if (filters.hc && !String(row.hc ?? '').toUpperCase().includes(filters.hc === 'oil' ? 'OIL' : 'GAS')) return false;
  if (filters.producing && what === 'fields' && !(row.status === 'Producing' || Number(row.oe12) > 0)) return false;
  if (filters.inService) {
    if (what === 'facilities' && !row.active) return false;
    if (what === 'pipelines' && String(row.phase ?? '').toUpperCase() !== 'IN SERVICE') return false;
  }
  return true;
};

/** Rows of the place, filtered and sorted (missing values last, then by name). */
export function listRows(rows, { what, where, sort, filters, type, viewBox }) {
  const spec = (SORTS[what] ?? []).find((s) => s.key === sort) ?? SORTS[what]?.[0];
  const out = rows.filter((r) => (!type || r.type === type) && inWhere(r, where, viewBox) && passes(r, filters, what));
  if (!spec) return out;
  const { key, dir } = spec;
  return out.sort((a, b) => {
    const x = a[key], y = b[key];
    if (key === 'name') return String(x ?? '').localeCompare(String(y ?? ''));
    const nx = x == null || x === '' ? null : Number(x);
    const ny = y == null || y === '' ? null : Number(y);
    if (nx == null && ny == null) return String(a.name).localeCompare(String(b.name));
    if (nx == null) return 1;
    if (ny == null) return -1;
    return (nx - ny) * dir || String(a.name).localeCompare(String(b.name));
  });
}

const KIND_IDS = new Set(KINDS.map((k) => k.id));
const TYPE_IDS = new Set(FACILITY_TYPES.map((t) => t.id));

/** ?browse=<what>&where=<world|c:XX|b:id|view>&sort=<key>&type=<facility type> → a query (null without ?browse=) */
export function queryFromParams(params) {
  const what = params.get('browse');
  if (!what || !KIND_IDS.has(what)) return null;
  const sorts = SORTS[what];
  const sort = sorts.some((s) => s.key === params.get('sort')) ? params.get('sort') : sorts[0].key;
  const w = params.get('where') ?? 'world';
  const where = w === 'world' || w === 'view' || /^c:[A-Z]{2}$/.test(w) || /^b:[a-z0-9-]+$/.test(w) ? w : 'world';
  const type = what === 'facilities' && TYPE_IDS.has(params.get('type')) ? params.get('type') : undefined;
  return { what, where, sort, ...(type ? { type } : {}) };
}

/** A query → its URL parameters */
export function queryToParams(q) {
  return { browse: q.what, ...(q.where && q.where !== 'world' ? { where: q.where } : {}), ...(q.sort && q.sort !== SORTS[q.what]?.[0]?.key ? { sort: q.sort } : {}), ...(q.type ? { type: q.type } : {}) };
}
