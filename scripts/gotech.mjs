/**
 * New Mexico: monthly production per well (OCD's ONGARD database, as published by GO-TECH – the Petroleum Recovery
 * Research Center at New Mexico Tech: https://octane.nmt.edu/gotech/Petroleum_Data/county.aspx). One CSV per county
 * and year, refreshed monthly: per well its property, operator (OGRID name), township/range/section/unit, pool
 * ("PURPLE SAGE;WOLFCAMP (GAS)") and oil (bbl), gas (mcf) and water per month.
 *
 * The OCD's own bulk data is on an FTP server (port 21), which the build cannot reach; GO-TECH serves the same
 * production over HTTPS. Wells are placed from their township, range, section and unit letter, with township centres
 * from the OCD's well coordinates (scripts/data/nm-townships.json, scripts/nm-townships.mjs).
 *
 * GEM's New Mexico units are a pool's formation split by operator ("Bone Spring - Chevron U S A Oil and Gas Asset"):
 * the pools' formation part ("WOLFCAMP (GAS)") is the field (scripts/statewells.mjs), the whole pool the group the
 * wells no unit takes are shown by.
 *
 * Licence: public records of the New Mexico Oil Conservation Division; GO-TECH states no licence. Credit: New Mexico
 * Oil Conservation Division, via GO-TECH (PRRC, New Mexico Tech) – docs/LICENSING.md.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipEntries } from './xlsx.mjs';
import { mi } from './statewells.mjs';
import { fetchRetry } from './lib.mjs';

export const PAGE = 'https://octane.nmt.edu/gotech/Petroleum_Data/county.aspx';
const BASE = 'https://octane.nmt.edu/gotech/Petroleum_Data/county/';
/** The counties with oil and gas production (the others have no files). */
export const COUNTIES = ['Lea', 'Eddy', 'Chaves', 'Roosevelt', 'San Juan', 'Rio Arriba', 'Sandoval', 'McKinley', 'Colfax', 'Harding', 'Union'];
const CACHE = path.resolve('.cache/gotech');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const STALE_MS = 7 * 24 * 3600 * 1000;

// ---- places -----------------------------------------------------------------------------------

/** "23S  ", "32E" → "23S 32E" (null when unreadable). */
export function townshipKey(twp, rge) {
  const t = /^\s*0*(\d+(?:\.\d+)?)\s*([NS])/i.exec(String(twp ?? '')), r = /^\s*0*(\d+(?:\.\d+)?)\s*([EW])/i.exec(String(rge ?? ''));
  return t && r ? `${t[1]}${t[2].toUpperCase()} ${r[1]}${r[2].toUpperCase()}` : null;
}

const UNIT_ROWS = ['DCBA', 'EFGH', 'LKJI', 'MNOP']; // the OCD's unit letters (quarter-quarters), north row first, west to east
/**
 * A section (1–36, numbered from the north-east corner, snaking) and unit letter → [miles east, miles north] of the
 * township's centre; the section's centre when the unit is a lot number or missing. Null for no section.
 */
export function sectionOffset(sec, unit) {
  const s = Number(sec) - 1;
  if (!(s >= 0 && s < 36)) return null;
  const row = Math.floor(s / 6), col = row % 2 === 0 ? 5 - (s % 6) : s % 6; // col 0 = west
  let x = col - 2.5, y = 2.5 - row;
  const u = String(unit ?? '').trim().toUpperCase();
  const r = UNIT_ROWS.findIndex((w) => u.length === 1 && w.includes(u));
  if (r >= 0) { x += (UNIT_ROWS[r].indexOf(u) + 0.5) / 4 - 0.5; y += 0.5 - (r + 0.5) / 4; }
  return [x, y];
}

let TOWNSHIPS = null;
const townships = () => (TOWNSHIPS ??= JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'nm-townships.json'), 'utf8')));

/** "20S 37E" → [rows north of the base line, columns east of the meridian] (township centres). */
const gridOf = (k) => {
  const m = /^([\d.]+)([NS]) ([\d.]+)([EW])$/.exec(k);
  return m && [(m[2] === 'N' ? 1 : -1) * (Number(m[1]) - 0.5), (m[4] === 'E' ? 1 : -1) * (Number(m[3]) - 0.5)];
};
/**
 * A township's centre: from the table, else from the nearest township in it (within three townships each way)
 * moved by six miles per township – wells in a few townships have no coordinates in the OCD's table.
 */
export function townshipCentre(k, table = townships()) {
  if (!k) return null;
  if (table[k]) return table[k];
  const g = gridOf(k);
  if (!g) return null;
  let best = null;
  for (const [o, c] of Object.entries(table)) {
    const h = gridOf(o);
    if (!h) continue;
    const dn = g[0] - h[0], de = g[1] - h[1];
    if (Math.abs(dn) > 3 || Math.abs(de) > 3) continue;
    const d = dn * dn + de * de;
    if (!best || d < best.d) best = { d, dn, de, c };
  }
  if (!best) return null;
  const lat = best.c[1] + (best.dn * 6) / 69.05;
  return [best.c[0] + (best.de * 6) / (69.17 * Math.cos((lat * Math.PI) / 180)), lat];
}

/** A well's [lon, lat] from township, range, section and unit; null when no township near it is in the table. */
export function nmPoint(twp, rge, sec, unit, table = townships()) {
  const c = townshipCentre(townshipKey(twp, rge), table);
  const off = sectionOffset(sec, unit);
  if (!c || !off) return null;
  const lat = c[1] + off[1] / 69.05;
  const lon = c[0] + off[0] / (69.17 * Math.cos((lat * Math.PI) / 180));
  return [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
}

// ---- names --------------------------------------------------------------------------------------

const WORDS = {
  UPR: 'UPPER', LWR: 'LOWER', MID: 'MIDDLE', SPR: 'SPRING', SPRIN: 'SPRING', SPRINGS: 'SPRING', BONESPRING: 'BONE SPRING',
  N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST', NE: 'NORTHEAST', NW: 'NORTHWEST', SE: 'SOUTHEAST', SW: 'SOUTHWEST', O: 'OIL', G: 'GAS',
};
/** A pool's formation part or a GEM New Mexico field as a key: "LWR BONE SPRIN" = "Lower Bone Spring", "BONE SPRING, NE" = "Bone Spring, Northeast". */
export function nmFieldKey(s) {
  const f = String(s ?? '').includes(';') ? String(s).split(';').slice(1).join(' ') : String(s ?? '');
  return f.toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').map((w) => WORDS[w] ?? w).join(' ');
}

// ---- files ------------------------------------------------------------------------------------

/** One CSV line → fields (double quotes allowed). */
function splitCsv(line) {
  if (!line.includes('"')) return line.split(',');
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}

/** Pools of carbon dioxide (Bravo Dome), not hydrocarbons. */
export const CO2_POOL = /CARBO?N DIOXIDE|\bCO2\b/i;

/**
 * A county-year CSV → wells { api, field (the pool), group (the pool), operator, point, prod: [[month index, oil bbl,
 * gas mcf]] } (months with no oil and no gas left out; wells without any left out).
 */
export function parseCounty(csv, table) {
  const lines = csv.split(/\r?\n/);
  const h = splitCsv(lines[0]).map((x) => x.trim());
  const col = (n) => {
    const i = h.indexOf(n);
    if (i < 0) throw new Error(`GO-TECH county file: no ${n} column – format changed?`);
    return i;
  };
  const c = { api: col('API'), op: col('OgridName'), twp: col('Township'), rge: col('Range'), sec: col('Section'), unit: col('Unit'), pool: col('PoolName'), year: col('Year') };
  const oil = Array.from({ length: 12 }, (_, k) => col(`Oil${k + 1}`)), gas = Array.from({ length: 12 }, (_, k) => col(`Gas${k + 1}`));
  const wells = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const r = splitCsv(line);
    const y = Number(r[c.year]);
    if (!y) continue;
    const prod = [];
    for (let m = 0; m < 12; m++) {
      const o = Number(r[oil[m]]) || 0, g = Number(r[gas[m]]) || 0;
      if (o > 0 || g > 0) prod.push([mi(y, m + 1), o, g]);
    }
    if (!prod.length) continue;
    const pool = r[c.pool].trim();
    if (CO2_POOL.test(pool)) continue;
    wells.push({ api: r[c.api].trim(), field: pool, group: pool, operator: r[c.op].trim(), point: nmPoint(r[c.twp], r[c.rge], r[c.sec], r[c.unit], table), prod });
  }
  return wells;
}

async function fetchZip(county, year, log) {
  await mkdir(CACHE, { recursive: true });
  const file = path.join(CACHE, `${county.replace(/ /g, '_')}${year}.zip`);
  if (existsSync(file) && Date.now() - (await stat(file)).mtimeMs < STALE_MS) return readFile(file);
  const r = await fetchRetry(`${BASE}${encodeURIComponent(county)}${year}.zip`, { headers: UA });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GO-TECH ${county} ${year}: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  log?.(`GO-TECH: ${county} ${year} (${Math.round(buf.length / 1e5) / 10} MB)`);
  await writeFile(file, buf);
  return buf;
}

/** New Mexico's wells (parseCounty) for this year and last year, from every producing county. */
export async function gotechProduction({ log = null, today = new Date() } = {}) {
  const year = today.getUTCFullYear();
  const byKey = new Map(); // a well's years in one (API, pool, operator)
  for (const county of COUNTIES) for (const y of [year - 1, year]) {
    const zip = await fetchZip(county, y, log);
    if (!zip) continue;
    const entries = zipEntries(zip);
    const csv = [...entries.keys()].find((n) => /\.csv$/i.test(n));
    if (!csv) throw new Error(`GO-TECH ${county} ${y}: no CSV in the zip`);
    for (const w of parseCounty(entries.get(csv)().toString('latin1'), townships())) {
      const k = `${w.api}|${w.group}|${w.operator}`;
      const had = byKey.get(k);
      if (had) { had.prod.push(...w.prod); had.point ??= w.point; } else byKey.set(k, w);
    }
  }
  const wells = [...byKey.values()];
  if (!wells.length) throw new Error('GO-TECH: no wells');
  const unplaced = wells.filter((w) => !w.point).length;
  if (unplaced) log?.(`GO-TECH: ${unplaced} wells without a township near them in scripts/data/nm-townships.json – placed by the rest of their pool`);
  return wells;
}
