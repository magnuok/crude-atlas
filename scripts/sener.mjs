/**
 * Mexico – production per well reported to the Secretaría de Energía (SENER, Dirección General de Monitoreo de la
 * Producción y Balance, "DGMPB"): the dataset "Volumen de producción nacional de hidrocarburos" on datos.gob.mx, one CSV
 * per month (or two) since January 2026, with one row per well and month:
 *   tipo_contractual, denominacion, nombre_campo, nombre_pozo, fecha, produccion_petroleo_bls, produccion_condensado_bls,
 *   produccion_agua_bls, gas_asociado_mmpc, gas_no_asociado_mmpc
 * Volumes are monthly totals (barrels; million cubic feet). SENER took over the CNH's production database when the CNH
 * was dissolved (2025); the series before 2026 is not published on datos.gob.mx.
 *
 * The CSVs are served from repodatos.atdt.gob.mx, which refuses requests from data centres ("Access Denied"). The files
 * are therefore uploaded by hand to the data bucket under inputs/mx/ (`node scripts/r2.mjs pull` puts them in
 * .cache/mx/); senerProduction() still tries the download first and uses the cached files when it is refused.
 *
 * The rows carry no coordinates: senerFields() matches the field names to Global Energy Monitor's Mexican units
 * ("Maloob Oil and Gas Field (federal offshore, Mexico)"); GEM's outline and owners stay, the reported monthly production
 * replaces GEM's annual estimate. Used by scripts/fetch-gem.mjs for the "mx" region; without any CSV Mexico keeps GEM's
 * estimates.
 *
 * Licence: Creative Commons Attribution 4.0 (datos.gob.mx), SENER named as the source (docs/LICENSING.md).
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { csvLine } from './bcer.mjs';
import { fetchRetry } from './lib.mjs';

export const PAGE = 'https://www.datos.gob.mx/dataset/produccion_hidrocarburos_2026';
const CACHE = path.resolve('.cache/mx');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const BBL_PER_SM3 = 6.2898;
const M3_PER_FT3 = 0.0283168;

const text = (v) => (v == null ? '' : String(v).trim());
/** "El Treinta" / "ELTREINTA" / "Ébano" → "ELTREINTA" / "ELTREINTA" / "EBANO": accents, case and spaces ignored. */
export const fieldKey = (s) => text(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
/** SENER fields that GEM lists under another name (fieldKey → fieldKey of GEM's unit). */
export const ALIASES = { EBANO: 'EBANOCHAPACAO' };

const mi = (x) => x.y * 12 + x.m - 1;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * One CSV (text) → [{ type, contract, field, well, y, m, oil, cond, water, gas }] with oil, condensate and water in
 * barrels and gas (associated + non-associated) in million cubic feet for the month. Throws when the header is not the
 * expected one (the file changed).
 */
export function senerCsv(csv) {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = csvLine(lines[0]).map((h) => text(h).toLowerCase());
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`SENER CSV: column "${name}" missing (header: ${header.join(', ')})`);
    return i;
  };
  const c = {
    type: col('tipo_contractual'), contract: col('denominacion'), field: col('nombre_campo'), well: col('nombre_pozo'), date: col('fecha'),
    oil: col('produccion_petroleo_bls'), cond: col('produccion_condensado_bls'), water: col('produccion_agua_bls'),
    gasA: col('gas_asociado_mmpc'), gasN: col('gas_no_asociado_mmpc'),
  };
  const out = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const r = csvLine(line);
    const d = /^(\d{4})-(\d{2})/.exec(text(r[c.date]));
    const field = text(r[c.field]);
    if (!d || !field) continue;
    out.push({
      type: text(r[c.type]), contract: text(r[c.contract]), field, well: text(r[c.well]), y: Number(d[1]), m: Number(d[2]),
      oil: num(r[c.oil]), cond: num(r[c.cond]), water: num(r[c.water]), gas: num(r[c.gasA]) + num(r[c.gasN]),
    });
  }
  return out;
}

/**
 * Rows of several files → one row per well and month. A month published again (SENER revises earlier months) is taken
 * from the file whose newest month is the latest; `files` is [{ name, rows }].
 */
export function mergeFiles(files) {
  const newest = (f) => Math.max(-1, ...f.rows.map(mi));
  const byKey = new Map();
  for (const f of [...files].sort((a, b) => newest(a) - newest(b) || a.name.localeCompare(b.name))) {
    const months = new Set(f.rows.map(mi));
    // a later file replaces the earlier files' rows for the months it covers
    for (const [k, r] of byKey) if (months.has(mi(r))) byKey.delete(k);
    for (const r of f.rows) {
      const k = `${r.contract}|${r.well}|${mi(r)}`;
      const prev = byKey.get(k);
      byKey.set(k, prev ? { ...prev, oil: prev.oil + r.oil, cond: prev.cond + r.cond, water: prev.water + r.water, gas: prev.gas + r.gas } : r);
    }
  }
  return [...byKey.values()];
}

/** The CSV links on the dataset page (repodatos.atdt.gob.mx). */
export function csvLinks(html) {
  return [...new Set([...html.matchAll(/href="(https?:\/\/[^"]+\.csv)"/gi)].map((m) => m[1]))];
}

/**
 * Every row SENER publishes: downloads the CSVs the dataset page lists that are not cached yet (the server refuses most
 * automated requests – then the files uploaded to inputs/mx/ are used) and reads every CSV in .cache/mx.
 * → { rows, files: [names], refused: [names] }
 */
export async function senerProduction({ log = null } = {}) {
  await mkdir(CACHE, { recursive: true });
  const refused = [];
  try {
    const r = await fetchRetry(PAGE, { headers: UA });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    for (const url of csvLinks(await r.text())) {
      const file = path.join(CACHE, path.basename(new URL(url).pathname));
      if (existsSync(file)) continue;
      const d = await fetchRetry(url, { headers: UA }).catch((e) => ({ ok: false, status: e.message }));
      const body = d instanceof Response && d.ok ? await d.text() : '';
      if (!d.ok || !/tipo_contractual/.test(body.slice(0, 200))) {
        refused.push(path.basename(file));
        continue;
      }
      log?.(`downloaded ${path.basename(file)}`);
      await writeFile(file, body);
    }
  } catch (e) {
    log?.(`WARNING SENER dataset page not read (${e.message}) – using the CSVs in .cache/mx`);
  }
  if (refused.length) log?.(`SENER: ${refused.length} CSVs not downloadable (${refused.join(', ')}) – upload them to the data bucket under inputs/mx/`);
  const names = existsSync(CACHE) ? (await readdir(CACHE)).filter((n) => n.toLowerCase().endsWith('.csv')).sort() : [];
  if (!names.length) throw new Error('no SENER CSV in .cache/mx – upload the dataset\'s CSVs to inputs/mx/ in the data bucket');
  const files = [];
  for (const name of names) files.push({ name, rows: senerCsv(await readFile(path.join(CACHE, name), 'utf8')) });
  return { rows: mergeFiles(files), files: names, refused };
}

/** Rows → monthly field entries in MSm³ (oil, condensate, water) and GSm³ (gas) as the app uses them. */
export function monthlyOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = mi(r);
    if (!by.has(k)) by.set(k, { y: r.y, m: r.m, oil: 0, gas: 0, ngl: null, cond: 0, oe: 0, water: 0 });
    const e = by.get(k);
    e.oil += r.oil / BBL_PER_SM3 / 1e6;
    e.cond += r.cond / BBL_PER_SM3 / 1e6;
    e.water += r.water / BBL_PER_SM3 / 1e6;
    e.gas += (r.gas * 1e6 * M3_PER_FT3) / 1e9;
  }
  return [...by.values()]
    .sort((a, b) => mi(a) - mi(b))
    .map((e) => ({ ...e, oil: r6(e.oil), cond: r6(e.cond), water: r6(e.water), gas: r6(e.gas), oe: r6(e.oil + e.cond + e.gas) }));
}

/**
 * What SENER's rows do to GEM's Mexican units (`units`: GEM feature properties, compared by identity):
 *   reported  unit → { monthly, oil12, gas12, last12, months, to, operator, contracts, rows }
 *             oil12 (oil and condensate) and gas12 are a year's production: the last 12 months, or – while SENER
 *             publishes fewer – the months there are scaled to a year (`months` says how many). Every unit is reported:
 *             a second GEM unit of the same field (GEM lists Ribereño twice) and a unit SENER has no field for
 *             (`listed` false) get no rows – SENER covers all of Mexico, so GEM's estimate would count twice.
 *   unmatched SENER fields without a GEM unit (no location), with bbl/d and MMcf/d over the same months
 *   to        the newest month (YYYY-MM)
 */
export function senerFields(rows, units) {
  const byField = new Map();
  for (const r of rows) {
    const own = fieldKey(r.field);
    const k = ALIASES[own] ?? own;
    if (!byField.has(k)) byField.set(k, []);
    byField.get(k).push(r);
  }
  const end = Math.max(...rows.map(mi));
  if (!Number.isFinite(end)) return { reported: new Map(), unmatched: [], to: null, months: 0 };
  const to = `${Math.floor(end / 12)}-${String((end % 12) + 1).padStart(2, '0')}`;
  const start = Math.max(end - 11, Math.min(...rows.map(mi)));
  const months = end - start + 1;
  const scale = 12 / months;
  const inYear = (e) => mi(e) >= start;

  const reported = new Map();
  const taken = new Set();
  for (const u of units) {
    const k = fieldKey(gemBase(u.PipelineName));
    const mine = byField.get(k);
    // SENER reports every producing well in Mexico: a unit it has no field for gets no production of its own (GEM's
    // estimate would count production SENER reports under another field a second time)
    const first = !!mine && !taken.has(k);
    if (mine) taken.add(k);
    const own = first ? mine : [];
    const monthly = monthlyOf(own);
    const year = monthly.filter(inYear);
    const oil12 = r6(year.reduce((t, e) => t + e.oil + e.cond, 0) * scale), gas12 = r6(year.reduce((t, e) => t + e.gas, 0) * scale);
    const contracts = [...new Set(own.map((r) => r.contract))];
    // assignments ("Asignación") are Pemex's; the contracts name no operator – GEM's stays
    const recent = own.filter((r) => mi(r) === end);
    const pemex = recent.length > 0 && recent.every((r) => /asignaci/i.test(r.type));
    reported.set(u, { monthly, oil12, gas12, last12: r6(oil12 + gas12), months, to, operator: pemex ? 'Petróleos Mexicanos' : null, contracts, rows: own, listed: !!mine });
  }
  const unmatched = [];
  for (const [k, list] of byField) {
    if (taken.has(k)) continue;
    const year = list.filter(inYear);
    const days = year.length ? months * 30.44 : 1;
    unmatched.push({ field: list[0].field, key: k, bpd: year.reduce((t, r) => t + r.oil + r.cond, 0) / days, mmcfd: year.reduce((t, r) => t + r.gas, 0) / days });
  }
  return { reported, unmatched, to, months };
}

const TYPE = / (Oil and Gas|Oil|Gas) (Field|Project|Unit|Block|Asset)s?( \(.*\))?$/;
/** "Maloob Oil and Gas Field (federal offshore, Mexico)" → "Maloob" */
export function gemBase(pipelineName) {
  return text(pipelineName).replace(TYPE, '').trim();
}
