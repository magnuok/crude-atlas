/**
 * North Dakota: monthly production per well from the Department of Mineral Resources' (NDIC Oil and Gas Division)
 * Monthly Production Report – one Excel workbook per month (https://www.dmr.nd.gov/oilgas/mprindex.asp), sheet "Oil":
 * per well its operator, field, pool, oil (bbl), gas (mcf, as produced), days and latitude/longitude. The sheet
 * "SkimmedCrudeRecovery" (oil skimmed at disposal sites) is not production and is left out.
 *
 * GEM's North Dakota units are fields split by operator ("Alexander - Grayson Mill Operating, Llc Oil and Gas
 * Asset"); scripts/statewells.mjs puts the wells into them.
 *
 * Licence: public information of the State of North Dakota, free of charge; the DMR disclaims warranties of accuracy
 * and timeliness (https://www.dmr.nd.gov/oilgas/disclaimer.asp). Credit: North Dakota Department of Mineral Resources,
 * Oil and Gas Division – docs/LICENSING.md.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readXlsx } from './xlsx.mjs';
import { mi } from './statewells.mjs';
import { fetchRetry } from './lib.mjs';

export const PAGE = 'https://www.dmr.nd.gov/oilgas/mprindex.asp';
const BASE = 'https://www.dmr.nd.gov/oilgas/mpr/';
export const DISCLAIMER_URL = 'https://www.dmr.nd.gov/oilgas/disclaimer.asp';
const CACHE = path.resolve('.cache/ndic');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const STALE_MS = 7 * 24 * 3600 * 1000;

/** The workbooks the index page lists → [{ y, m, file }], oldest first. */
export function listWorkbooks(html) {
  const out = new Map();
  for (const m of html.matchAll(/year:\s*"(\d{4})",\s*month:\s*"(\d{2})",\s*fileName:\s*"([^"]+\.xlsx)"/g)) out.set(`${m[1]}-${m[2]}`, { y: Number(m[1]), m: Number(m[2]), file: m[3] });
  return [...out.values()].sort((a, b) => a.y - b.y || a.m - b.m);
}

/** The "Oil" sheet's rows → [[api, field, operator, lon, lat, oil bbl, gas mcf]] for wells with oil or gas. */
export function parseOilSheet(rows) {
  const h = (rows[0] ?? []).map((x) => String(x ?? '').trim());
  const col = (n) => {
    const i = h.indexOf(n);
    if (i < 0) throw new Error(`NDIC monthly production report: no ${n} column – format changed?`);
    return i;
  };
  const c = { api: col('API_WELLNO'), op: col('Company'), field: col('FieldName'), oil: col('Oil'), gas: col('Gas'), lat: col('Lat'), lon: col('Long') };
  const out = [];
  for (const r of rows.slice(1)) {
    const oil = Number(r[c.oil]) || 0, gas = Number(r[c.gas]) || 0;
    if (!(oil > 0 || gas > 0)) continue;
    const lat = Number(r[c.lat]), lon = Number(r[c.lon]);
    const ok = lat > 45 && lat < 49.1 && lon > -104.2 && lon < -96.5;
    out.push([String(r[c.api] ?? '').trim(), String(r[c.field] ?? '').trim(), String(r[c.op] ?? '').trim(), ok ? Math.round(lon * 1e5) / 1e5 : null, ok ? Math.round(lat * 1e5) / 1e5 : null, oil, gas]);
  }
  return out;
}

/** One month's parsed sheet, cached (the three newest months are fetched again after a week – late amendments). */
async function month(wb, recent, log) {
  const file = path.join(CACHE, `${wb.file.replace(/\.xlsx$/, '')}.json.gz`);
  if (existsSync(file) && (!recent || Date.now() - (await stat(file)).mtimeMs < STALE_MS)) return JSON.parse(gunzipSync(await readFile(file)));
  const r = await fetchRetry(`${BASE}${wb.file}`, { headers: UA });
  if (!r.ok) throw new Error(`NDIC ${wb.file}: HTTP ${r.status}`);
  const sheets = readXlsx(Buffer.from(await r.arrayBuffer()), { sheets: (n) => n === 'Oil' });
  const rows = sheets instanceof Map ? sheets.get('Oil') : sheets.Oil;
  if (!rows) throw new Error(`NDIC ${wb.file}: no "Oil" sheet – format changed?`);
  const parsed = parseOilSheet(rows);
  log?.(`NDIC: ${wb.file} – ${parsed.length} wells`);
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, gzipSync(JSON.stringify(parsed)));
  return parsed;
}

/** North Dakota's wells over the newest `months` workbooks: [{ api, field, group, operator, point, prod }] (statewells.mjs). */
export async function ndicProduction({ log, months = 14 } = {}) {
  const r = await fetchRetry(PAGE, { headers: UA });
  if (!r.ok) throw new Error(`${PAGE}: HTTP ${r.status}`);
  const list = listWorkbooks(await r.text()).slice(-months);
  if (!list.length) throw new Error(`${PAGE}: no Excel workbooks listed – page changed?`);
  const wells = new Map();
  for (const [k, wb] of list.entries()) {
    for (const [api, field, operator, lon, lat, oil, gas] of await month(wb, k >= list.length - 3, log)) {
      const key = `${api}|${field}|${operator}`;
      let w = wells.get(key);
      if (!w) wells.set(key, (w = { api, field, group: field, operator, point: lon != null ? [lon, lat] : null, prod: [] }));
      w.prod.push([mi(wb.y, wb.m), oil, gas]);
    }
  }
  return [...wells.values()];
}
