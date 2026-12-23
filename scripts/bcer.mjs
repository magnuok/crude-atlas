/**
 * British Columbia: monthly production per well completion reported to the BC Energy Regulator (BCER), added to GEM's
 * Canada region as fields of their own – Global Energy Monitor has no units in British Columbia at all (the Montney,
 * Horn River and Liard gas, ~90 bcm/y of raw gas).
 *
 *   prod_csv.zip   "zone_prd_*" – production per well completion event and month since 1954 (gas e3m3, oil, condensate
 *                  and water m3), with the field area code of the completion
 *   drill_csv.zip  area.csv (field names), wells.csv (operator and surface location of each well), clients.csv
 *                  (operator names)
 *   DataBC         the BCER's field outlines ("OGC Oil and Gas Fields", "OGC Oil and Gas Regional Fields" – the Montney,
 *                  Deep Basin, Horn River and Liard regional fields) by field area code
 *
 * A field here is a BCER field area: production of every completion in the area, monthly from FIRST_YEAR; the operator
 * is the one that operates the most of the area's production over the last 12 months, and the operators' shares of
 * that production stand in for owners (the BCER publishes no equity). Areas with no outline sit at the median of
 * their producing wells. Gas storage withdrawals (operators named "… Gas Storage") are left out.
 *
 * Licence: BC Energy Regulator Open Data Licence (based on the Open Government Licence – British Columbia 2.0):
 * free use, also commercial, with the attribution "Contains information licensed under the BC Energy Regulator
 * Open Data Licence" (docs/LICENSING.md). The outlines on DataBC are under the Open Government Licence – BC.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { arcgisQuery, round, fetchRetry } from './lib.mjs';
import { zipEntries } from './xlsx.mjs';

export const URLS = {
  prod: 'https://iris.bcogc.ca/download/prod_csv.zip',
  drill: 'https://iris.bcogc.ca/download/drill_csv.zip',
  fields: 'https://maps.gov.bc.ca/arcgis/rest/services/whse/bcgw_pub_whse_mineral_tenure/MapServer/75',
  regional: 'https://maps.gov.bc.ca/arcgis/rest/services/whse/bcgw_pub_whse_mineral_tenure/MapServer/53',
};
export const LICENCE_URL = 'https://www.bc-er.ca/files/gis/BCER-Open-Data-Licence.pdf';
const CACHE = path.resolve('.cache/bcer');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
/** First year read: the production files are split 1954–2006, 2007–2015, 2016–2024, 2025 on. */
export const FIRST_YEAR = 2016;

const text = (v) => (v == null ? '' : String(v).trim());

/** One line of the BCER's CSV files: every value quoted, no quotes inside values. */
export function csvLine(line) {
  const out = [];
  let cell = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cell); cell = ''; }
    else if (c !== '\r') cell += c;
  }
  out.push(cell);
  return out;
}

/**
 * A BCER CSV file (a title line such as "WELLS FILE", then the header) → { header, rows } where rows is an iterator
 * of arrays. The header names are trimmed; the files are Latin-1.
 */
export function bcerCsv(buf) {
  const lines = buf.toString('latin1').split('\n');
  const hi = lines.findIndex((l, i) => i < 3 && /","/.test(l));
  if (hi < 0) throw new Error('BCER CSV: no header line – format changed?');
  const header = csvLine(lines[hi]).map(text);
  return {
    header,
    col(name) {
      const i = header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
      if (i < 0) throw new Error(`BCER CSV: no "${name}" column (have ${header.join(', ')}) – format changed?`);
      return i;
    },
    *rows() {
      for (let i = hi + 1; i < lines.length; i++) if (lines[i].trim()) yield csvLine(lines[i]);
    },
  };
}

/** "56465142" (dd mm ss.ss, NAD83) → 56.78095; longitudes ("121561601", ddd mm ss.ss) are west, so negative. */
export function dms(v, west = false) {
  const s = text(v);
  if (!/^\d{7,9}$/.test(s)) return null;
  const deg = Number(s.slice(0, s.length - 6)), min = Number(s.slice(-6, -4)), sec = Number(s.slice(-4)) / 100;
  const d = deg + min / 60 + sec / 3600;
  return round(west ? -d : d, 5);
}

/** "Tourmaline Oil Corp." → "Tourmaline Oil"; "PETRONAS Energy Canada Ltd." → "PETRONAS Energy Canada". */
export function operatorName(s) {
  const name = text(s).replace(/[\s,]+(Limited|Ltd\.?|Inc\.?|Corp\.?|Corporation|ULC|LP|L\.P\.|Partnership)\.?$/i, '').replace(/[\s,]+(Limited|Ltd\.?|Inc\.?|Corp\.?|ULC)\.?$/i, '').trim();
  if (!name) return null;
  // some clients are written in capitals ("VERMILION ENERGY INC.")
  return name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s\-/(&])([a-z])/g, (m, p, c) => p + c.toUpperCase()) : name;
}

// ---- production per field area ----------------------------------------------------------------

const mi = (y, m) => y * 12 + m - 1;
const ym = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

/**
 * The production files → Map<area code, { months: Map<month index, [gas e3m3, oil m3, cond m3, water m3]>,
 * byOperator: Map<operator id, Map<month index, o.e. m3>>, wells: Set<WA number> }>, from FIRST_YEAR.
 * `operatorOf` maps a WA number to its operator id; `skip` (operator id → true) leaves wells out.
 */
export function productionByArea(files, { operatorOf = (_well) => /** @type {string | null} */ (null), skip = (_operator) => /** @type {boolean} */ (false) } = {}) {
  const areas = new Map();
  for (const buf of files) {
    const t = bcerCsv(buf);
    const c = {
      wa: t.col('Wa_num'), period: t.col('Prod_period'), area: t.col('Area_code'),
      gas: t.col('Gas_prod_vol (e3m3)'), oil: t.col('Oil_prod_vol (m3)'), water: t.col('Water_prod_vol (m3)'), cond: t.col('Cond_prod_vol (m3)'),
    };
    for (const r of t.rows()) {
      const p = text(r[c.period]);
      const y = Number(p.slice(0, 4)), m = Number(p.slice(4, 6));
      if (!(y >= FIRST_YEAR) || !(m >= 1 && m <= 12)) continue;
      const gas = Number(r[c.gas]) || 0, oil = Number(r[c.oil]) || 0, cond = Number(r[c.cond]) || 0, water = Number(r[c.water]) || 0;
      if (!(gas || oil || cond)) continue;
      const wa = text(r[c.wa]);
      const op = operatorOf(wa);
      if (op != null && skip(op)) continue;
      const code = text(r[c.area]);
      let a = areas.get(code);
      if (!a) areas.set(code, (a = { months: new Map(), byOperator: new Map(), wells: new Set() }));
      const i = mi(y, m);
      const v = a.months.get(i) ?? [0, 0, 0, 0];
      v[0] += gas; v[1] += oil; v[2] += cond; v[3] += water;
      a.months.set(i, v);
      if (op != null) {
        const byOp = a.byOperator.get(op) ?? new Map();
        byOp.set(i, (byOp.get(i) ?? 0) + oil + cond + gas); // e3m3 gas ≈ m3 o.e. (1000 Sm³ gas = 1 Sm³ o.e.)
        a.byOperator.set(op, byOp);
      }
      a.wells.add(wa);
    }
  }
  return areas;
}

/**
 * The newest month with complete reporting: the last month whose o.e. is at least 80 % of the median of the six
 * before it (late reports leave the newest months short).
 */
export function lastCompleteMonth(areas) {
  const tot = new Map();
  for (const a of areas.values()) for (const [i, v] of a.months) tot.set(i, (tot.get(i) ?? 0) + v[0] + v[1] + v[2]);
  const idx = [...tot.keys()].sort((a, b) => a - b);
  for (let k = idx.length - 1; k >= 6; k--) {
    const prev = idx.slice(k - 6, k).map((i) => tot.get(i)).sort((a, b) => a - b);
    const median = (prev[2] + prev[3]) / 2;
    if (tot.get(idx[k]) >= 0.8 * median) return idx[k];
  }
  return idx.at(-1) ?? null;
}

/**
 * Field areas → [{ code, name, geometry, monthly, oil12, gas12, cond12, oe12, to, last, operators: [{ company, share }],
 * wells }] – one entry per area with production since FIRST_YEAR. `names`: area code → name; `operators`: operator
 * id → name; `outlines`: area code → GeoJSON geometry; `wellsAt`: WA number → [lon, lat].
 */
export function bcFields(areas, { names, operators, outlines, wellsAt, to = lastCompleteMonth(areas) }) {
  const out = [];
  for (const [code, a] of areas) {
    const idx = [...a.months.keys()].filter((i) => i <= to).sort((x, y) => x - y);
    if (!idx.length) continue;
    const monthly = idx.map((i) => {
      const [gas, oil, cond, water] = a.months.get(i);
      const g = gas / 1e6, o = oil / 1e6, c = cond / 1e6;
      return { y: Math.floor(i / 12), m: (i % 12) + 1, oil: round(o, 6), gas: round(g, 6), ngl: 0, cond: round(c, 6), oe: round(o + c + g, 6), water: round(water / 1e6, 6) };
    });
    const recent = monthly.filter((x) => mi(x.y, x.m) > to - 12);
    const sum = (k) => round(recent.reduce((t, x) => t + x[k], 0), 6);
    const opShare = [...a.byOperator].map(([id, m]) => [id, [...m].filter(([i]) => i > to - 12 && i <= to).reduce((t, [, v]) => t + v, 0)]).filter(([, v]) => v > 0);
    const opTotal = opShare.reduce((t, [, v]) => t + v, 0);
    const ops = new Map();
    for (const [id, v] of opShare) {
      const company = operatorName(operators.get(id)) ?? `BCER client ${id}`;
      ops.set(company, (ops.get(company) ?? 0) + v);
    }
    const coords = [...a.wells].map((w) => wellsAt.get(w)).filter(Boolean);
    const median = (k) => { const s = coords.map((c) => c[k]).sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    const geometry = outlines.get(code) ?? (coords.length ? { type: 'Point', coordinates: [median(0), median(1)] } : null);
    out.push({
      code,
      name: names.get(code) ?? `Area ${code}`,
      geometry,
      outline: outlines.has(code),
      monthly,
      oil12: sum('oil'), gas12: sum('gas'), cond12: sum('cond'), oe12: sum('oe'),
      to: ym(to),
      last: (() => { const l = monthly.filter((x) => x.oe > 0).at(-1); return l ? `${l.y}-${String(l.m).padStart(2, '0')}` : null; })(),
      operators: [...ops].sort((x, y) => y[1] - x[1]).map(([company, v]) => ({ company, share: round((100 * v) / opTotal, 2) })),
      wells: a.wells.size,
    });
  }
  return out.sort((x, y) => y.oe12 - x.oe12);
}

// ---- download -----------------------------------------------------------------------------

/** A download, cached for a week. */
async function cached(url, log) {
  const file = path.join(CACHE, path.basename(new URL(url).pathname));
  if (!existsSync(file) || Date.now() - (await stat(file)).mtimeMs > 7 * 86400e3) {
    log?.(`downloading ${url}`);
    const r = await fetchRetry(url, { headers: UA });
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
  }
  return readFile(file);
}

/** Field outlines by area code (the regional fields' and the fields' polygons of one code merged). */
async function outlines(log) {
  const file = path.join(CACHE, 'outlines.json');
  let feats;
  if (existsSync(file) && Date.now() - (await stat(file)).mtimeMs < 30 * 86400e3) feats = JSON.parse(await readFile(file, 'utf8'));
  else {
    feats = [];
    for (const url of [URLS.fields, URLS.regional]) feats.push(...(await arcgisQuery(url, { outFields: 'FIELD_AREA_CODE,FIELD_AREA_NAME', page: 1000, extra: { outSR: '4326', geometryPrecision: '5' }, log })));
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, JSON.stringify(feats));
  }
  const by = new Map();
  for (const f of feats) {
    const code = text(f.properties?.FIELD_AREA_CODE);
    const g = f.geometry;
    if (!code || !g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    by.set(code, [...(by.get(code) ?? []), ...polys]);
  }
  return new Map([...by].map(([code, polys]) => [code, polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys }]));
}

/** Everything bcFields needs, read from the BCER's downloads and DataBC. */
export async function bcProduction({ log = null } = {}) {
  const drill = zipEntries(await cached(URLS.drill, log));
  const need = (name) => {
    const e = drill.get(name);
    if (!e) throw new Error(`BCER drill_csv.zip: no ${name} – format changed?`);
    return bcerCsv(e());
  };
  const area = need('area.csv'), clients = need('clients.csv'), wells = need('wells.csv');
  const names = new Map();
  for (const r of area.rows()) names.set(text(r[area.col('Area Code')]), text(r[area.col('Area Desc')]));
  const operators = new Map();
  for (const r of clients.rows()) operators.set(text(r[clients.col('Client Id')]), text(r[clients.col('Client Name')]));
  const operatorOfWell = new Map(), wellsAt = new Map();
  const w = { wa: wells.col('WA Num'), op: wells.col('Oper Id'), lat: wells.col('Surf Nad83 Lat'), lon: wells.col('Surf Nad83 Long') };
  for (const r of wells.rows()) {
    const wa = text(r[w.wa]);
    operatorOfWell.set(wa, text(r[w.op]));
    const lat = dms(r[w.lat]), lon = dms(r[w.lon], true);
    if (lat && lon) wellsAt.set(wa, [lon, lat]);
  }
  const storage = new Set([...operators].filter(([, n]) => /gas storage/i.test(n)).map(([id]) => id));

  const prod = zipEntries(await cached(URLS.prod, log));
  const files = [...prod.keys()].filter((n) => {
    const m = /^zone_prd_(\d{4})_to_(\d{4}|present)\.csv$/i.exec(n);
    return m && (m[2] === 'present' || Number(m[2]) >= FIRST_YEAR);
  });
  if (!files.some((n) => /present/i.test(n))) throw new Error('BCER prod_csv.zip: no zone_prd_*_to_present.csv – format changed?');
  const areas = productionByArea(files.map((n) => prod.get(n)()), { operatorOf: (wa) => operatorOfWell.get(wa) ?? null, skip: (op) => storage.has(op) });
  return { areas, names, operators, outlines: await outlines(log), wellsAt };
}
