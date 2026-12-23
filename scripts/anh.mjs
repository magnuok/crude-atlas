/**
 * Colombia – production per field reported to the Agencia Nacional de Hidrocarburos (ANH):
 * "Producción fiscalizada" workbooks on the ANH's production statistics page, one for crude oil (barrels per
 * calendar day, "BPDC") and one for gas (million cubic feet per day, "Mpcpd") per year. The first sheet has one row per
 * department, municipality, operator, field and contract and one column per month (daily averages).
 *
 * The rows carry no coordinates. Global Energy Monitor's Colombian units are built from the same register: a unit is
 * named after the field and, where ANH splits it, the municipality and/or operator ("Castilla Norte (Acacias)",
 * "Cuerva Oeste (Perenco - Paz de Ariporo)"). anhFields() matches the rows to those units; GEM's location and owners
 * stay, the reported monthly production replaces GEM's annual estimate. Used by scripts/fetch-gem.mjs for the
 * "sa" region; if the ANH cannot be read Colombia keeps GEM's estimates.
 *
 * Gas is the fiscalised volume (it includes gas re-injected or used on site), as the ANH reports it per field.
 * Licence: the ANH's site terms ("Política de privacidad y condiciones de uso del sitio web", 2014) allow downloads for
 * personal, non-profit use with the ANH named as the source; commercial reproduction needs its written permission
 * (docs/LICENSING.md).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readXlsx } from './xlsx.mjs';
import { fetchRetry } from './lib.mjs';

const BASE = 'https://www.anh.gov.co';
export const PAGE = `${BASE}/es/operaciones-y-regal%C3%ADas/sistemas-integrados-operaciones/estad%C3%ADsticas-de-producci%C3%B3n/`;
const CACHE = path.resolve('.cache/anh');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
/** First year read: the workbooks before 2013 are not on the page. */
const FIRST_YEAR = 2013;

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const BBL_PER_SM3 = 6.2898;
const M3_PER_FT3 = 0.0283168;

const text = (v) => (v == null ? '' : String(v).trim());
/** "CAÑO LIMÓN" / "Caño Limon" → "CANO LIMON" */
export const key = (s) => text(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
/** key without spaces: "VILLA NUEVA" = "VILLANUEVA" */
const tight = (s) => key(s).replace(/ /g, '');
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// ---- workbooks ------------------------------------------------------------------------------

/**
 * One "Campos" sheet → [{ dept, muni, operator, field, contract, monthly: [{ y, m, v }] }] with v the reported daily
 * average. `year` comes from the file name; the sheet's month columns are found by their Spanish names.
 */
export function anhSheet(rows, year) {
  const hi = rows.findIndex((r) => r.some((v) => key(v) === 'CAMPO') && r.some((v) => key(v) === 'MUNICIPIO'));
  if (hi < 0) return null;
  const header = rows[hi].map((v) => key(v));
  const col = (name) => header.indexOf(name);
  const c = { dept: col('DEPARTAMENTO'), muni: col('MUNICIPIO'), operator: col('OPERADORA'), field: col('CAMPO'), contract: col('CONTRATO') };
  if (c.field < 0 || c.muni < 0) return null;
  const months = header.map((h, i) => [MESES.indexOf(h.toLowerCase()) + 1, i]).filter(([m]) => m > 0);
  if (!months.length) return null;
  const out = [];
  for (const row of rows.slice(hi + 1)) {
    const field = text(row[c.field]);
    // totals and footnotes have no field
    if (!field || /^total/i.test(text(row[c.dept]))) continue;
    const monthly = [];
    for (const [m, i] of months) {
      const v = Number(row[i]);
      if (Number.isFinite(v) && v > 0) monthly.push({ y: year, m, v });
    }
    out.push({ dept: text(row[c.dept]), muni: text(row[c.muni]), operator: text(row[c.operator]), field, contract: text(row[c.contract]), monthly });
  }
  return out;
}

/** The workbook links on the statistics page: [{ url, kind: 'oil'|'gas', year }], every year since FIRST_YEAR. */
export function workbookLinks(html) {
  const out = new Map();
  for (const [, href] of html.matchAll(/href="([^"]+\.xlsx)"/gi)) {
    const name = decodeURIComponent(path.basename(href));
    const m = /(Crudo|Gas)_(\d{4})/i.exec(name);
    if (!m || !/Fiscalizada|Balance/i.test(name)) continue;
    const kind = /crudo/i.test(m[1]) ? 'oil' : 'gas';
    const year = Number(m[2]);
    if (year < FIRST_YEAR) continue;
    // "Producción fiscalizada" wins over an older "Balance de producción" of the same year
    const k = `${kind}-${year}`;
    if (!out.has(k) || /Fiscalizada/i.test(name)) out.set(k, { url: new URL(href, BASE).href, kind, year });
  }
  return [...out.values()].sort((a, b) => a.year - b.year || a.kind.localeCompare(b.kind));
}

async function fetchText(url) {
  const r = await fetchRetry(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

/** A workbook, cached; this year's and last year's are fetched again after a week (the ANH adds months). */
async function workbook(link, log) {
  const file = path.join(CACHE, `${link.kind}-${link.year}.xlsx`);
  const recent = link.year >= new Date().getUTCFullYear() - 1;
  if (!existsSync(file) || (recent && Date.now() - (await stat(file)).mtimeMs > 7 * 86400e3)) {
    log?.(`downloading ${link.kind} ${link.year}`);
    const r = await fetchRetry(link.url, { headers: UA });
    if (!r.ok) throw new Error(`${link.url}: HTTP ${r.status}`);
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
  }
  return readXlsx(await readFile(file));
}

/** Every oil and gas row of every year: { oil: rows[], gas: rows[], years } (rows as anhSheet gives them). */
export async function anhProduction({ log = null } = {}) {
  const links = workbookLinks(await fetchText(PAGE));
  if (!links.some((l) => l.kind === 'oil') || !links.some((l) => l.kind === 'gas')) throw new Error(`ANH: no production workbooks found on ${PAGE} – page changed?`);
  const out = { oil: [], gas: [], years: { oil: [], gas: [] } };
  for (const link of links) {
    const sheets = await workbook(link, log);
    let rows = null;
    // the per-field sheet comes first ("Campos bpdc", "Campos Mpcpd"); the gas workbooks add one sheet per month
    for (const sheetRows of sheets.values()) if ((rows = anhSheet(sheetRows, link.year))) break;
    if (!rows) {
      log?.(`WARNING ANH ${link.kind} ${link.year}: no sheet with one row per field – skipped`);
      continue;
    }
    out[link.kind].push(...rows);
    out.years[link.kind].push(link.year);
  }
  return out;
}

// ---- into GEM's Colombian units -----------------------------------------------------------

const TYPE = / (Oil and Gas|Oil|Gas) (Field|Project|Unit|Block)s?( \(.*\))?$/;
/**
 * A GEM unit name → { base, qualifiers, project }: "Cuerva Oeste (Perenco - Paz de Ariporo) Oil and Gas Field (Casanare,
 * Colombia)" → base "CUERVA OESTE", qualifiers ["PERENCO", "PAZ DE ARIPORO"].
 */
export function gemUnitName(pipelineName) {
  const s = text(pipelineName);
  const t = TYPE.exec(s);
  const head = t ? s.slice(0, t.index) : s;
  const q = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(head);
  return {
    base: key(q ? q[1] : head),
    qualifiers: q ? q[2].split(/\s+-\s+/).map(key).filter(Boolean) : [],
    project: /Project/.test(t?.[2] ?? ''),
  };
}

/** Does a GEM qualifier ("ACACIAS", "PERENCO", "GEOPARK", "BOYACA") name this row's municipality, operator or department? */
export function qualifies(qualifier, row) {
  const q = tight(qualifier);
  if (!q) return false;
  return [row.muni, row.dept].some((v) => tight(v) === q) || tight(row.operator).includes(q);
}

/**
 * How a field is matched: the ANH's "unified" fields drop the word ("UNIFICADO PALOGRANDE", "Lisama Unificado"), "Y" and
 * "AND" are the same ("CARACARA SUR B Y C" = GEM's "Caracara Sur B and C").
 */
export const fieldKey = (s) => key(s).replace(/\bUNIFICAD[OA]\b/g, ' ').replace(/\bAND\b/g, 'Y').replace(/\s+/g, ' ').trim();
/**
 * ANH fields that GEM lists under another name (fieldKey → fieldKey of GEM's unit). Their rows go to that unit whatever
 * its municipality or operator qualifier says. NARE UNIFICADO is the Nare association (Jazmín, Abarco, Girasol,
 * Underriver …), reported as one field since September 2025: it goes to Jazmín, the largest; the others keep their
 * history up to then.
 */
export const ALIASES = { NARE: 'JAZMIN', 'MAGICO EXPLORATORIO': 'MAGICO', 'COSTAYACO VONU': 'COSTAYACO', 'LORO ACAE': 'ACAE SAN MIGUEL', KITARO: 'KITARO AKIRA' };

const mi = (x) => x.y * 12 + x.m - 1;
const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** Oil (bbl/d) and gas (MMcf/d) rows → monthly field entries in MSm³ / GSm³ as the app uses them. */
export function monthlyOf(oilRows, gasRows) {
  const by = new Map();
  const at = (x) => {
    const k = mi(x);
    if (!by.has(k)) by.set(k, { y: x.y, m: x.m, oil: 0, gas: 0, ngl: null, cond: null, oe: 0, water: null });
    return by.get(k);
  };
  for (const r of oilRows) for (const x of r.monthly) at(x).oil += (x.v * daysIn(x.y, x.m)) / BBL_PER_SM3 / 1e6;
  for (const r of gasRows) for (const x of r.monthly) at(x).gas += (x.v * 1e6 * M3_PER_FT3 * daysIn(x.y, x.m)) / 1e9;
  return [...by.values()]
    .sort((a, b) => mi(a) - mi(b))
    .map((e) => ({ ...e, oil: r6(e.oil), gas: r6(e.gas), oe: r6(e.oil + e.gas) }));
}

/**
 * What the ANH rows do to GEM's Colombian units (`units`: GEM feature properties, compared by identity):
 *   reported  unit → { monthly, oil12, gas12, last12, to, operator, rows }  monthly in MSm³ (oil) and GSm³ (gas); oil12/gas12/last12
 *             are the 12 months up to `to`, the newest month the ANH reports. A unit whose rows all belong to more
 *             specific units of the same field (a "Project" or a name without qualifier next to "X (Acacias)"), or whose
 *             municipality or operator no longer appears in the field's rows, is reported with no production of its own:
 *             the field's production is on the other units.
 *   unmatched ANH fields without a GEM unit (no location), with bbl/d and MMcf/d over the last 12 months
 * Every row goes to one unit at most: units with more qualifiers choose first, units without any take what is left.
 */
export function anhFields({ oil, gas }, units) {
  const all = [...oil.map((r) => ({ ...r, kind: 'oil' })), ...gas.map((r) => ({ ...r, kind: 'gas' }))];
  const byField = new Map();
  for (const r of all) {
    const own = fieldKey(r.field);
    const k = ALIASES[own] ?? own;
    if (k !== own) r.alias = true;
    if (!byField.has(k)) byField.set(k, []);
    byField.get(k).push(r);
  }
  const end = Math.max(...all.flatMap((r) => r.monthly.map(mi)));
  const to = Number.isFinite(end) ? `${Math.floor(end / 12)}-${String((end % 12) + 1).padStart(2, '0')}` : null;

  const named = units.map((u) => ({ u, ...gemUnitName(u.PipelineName) })).map((x) => ({ ...x, base: fieldKey(x.base) })).filter((x) => byField.has(x.base));
  // most specific first: "Curito (Invepetrol - Orocue)" before "Curito (Invepetrol)" before "Curito"
  named.sort((a, b) => b.qualifiers.length - a.qualifiers.length || Number(a.project) - Number(b.project));
  const taken = new Set();
  const reported = new Map();
  for (const x of named) {
    const rows = byField.get(x.base);
    const mine = rows.filter((r) => !taken.has(r) && (r.alias || x.qualifiers.every((q) => qualifies(q, r))));
    // a unit whose qualifiers match none of the field's rows (an older municipality or operator split) gets no production:
    // the ANH reports the whole field under the other units
    mine.forEach((r) => taken.add(r));
    const monthly = monthlyOf(mine.filter((r) => r.kind === 'oil'), mine.filter((r) => r.kind === 'gas'));
    const last = monthly.filter((e) => mi(e) > end - 12);
    const oil12 = r6(last.reduce((t, e) => t + e.oil, 0)), gas12 = r6(last.reduce((t, e) => t + e.gas, 0));
    // the operator of the row that produced most in the newest year it produced
    const recent = [...mine].sort((a, b) => Math.max(0, ...b.monthly.map(mi)) - Math.max(0, ...a.monthly.map(mi)) || b.monthly.reduce((t, e) => t + e.v, 0) - a.monthly.reduce((t, e) => t + e.v, 0));
    // a unit that now carries another field's production (ALIASES) is shown under the ANH's name
    const renamed = recent[0]?.alias && recent[0].monthly.some((e) => mi(e) > end - 12) ? recent[0].field : null;
    reported.set(x.u, { monthly, oil12, gas12, last12: r6(oil12 + gas12), to, operator: recent[0]?.operator ?? null, rows: mine, name: renamed });
  }
  const unmatched = [];
  for (const [k, rows] of byField) {
    const left = rows.filter((r) => !taken.has(r));
    if (!left.length) continue;
    const avg = (kind) => left.filter((r) => r.kind === kind).flatMap((r) => r.monthly.filter((e) => mi(e) > end - 12)).reduce((t, e) => t + e.v, 0) / 12;
    unmatched.push({ field: left[0].field, key: k, munis: [...new Set(left.map((r) => r.muni))], operator: left[0].operator, bpd: avg('oil'), mmcfd: avg('gas') });
  }
  return { reported, unmatched, to };
}

/** "ECOPETROL S,A," / "GRAN TIERRA ENERGY COLOMBIA GMBH SUCURSAL COLOMBIA" → "Ecopetrol" / "Gran Tierra Energy Colombia". */
export function operatorName(s) {
  const t = text(s)
    .replace(/[.,]/g, ' ')
    .replace(/\b(S ?A ?S|S ?A|LTDA|LIMITED|LTD|INC|CORP|CORPORATION|GMBH|LLC|B ?V|PLC|SUCURSAL( EN)? COLOMBIA|SUCURSAL|E S P)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t ? t.toLowerCase().replace(/(^|[\s\-/(])([a-zñáéíóú])/g, (m, p, c) => p + c.toUpperCase()) : null;
}
