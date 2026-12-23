/**
 * EITI (Extractive Industries Transparency Initiative): oil and gas production per licence block, as the
 * implementing countries disclose it in their EITI reports, from the EITI database (eiti-database.eiti.org,
 * table view_project_production). The EITI asks for its data to be published under an open licence,
 * preferably CC BY 4.0 (EITI Open Data Policy); the source is named.
 *
 * The figures are annual and two to four years old. They are used for their split, not their level: the
 * country's total today (EIA, public/data/countries.json) is spread over the blocks in the proportions the
 * latest EITI year gives, and each block's share over the GEM units in the block in proportion to GEM's
 * estimates – the block totals follow the EITI, the split inside a block is an approximation.
 *
 * Only Angola so far: its EITI reports give every producing block (Bloco 0, 14, 15, 15/06, 17 …), and GEM lists
 * both the blocks and the fields inside them, so its estimates count most of the country twice.
 *
 * Usage (from fetch-gem.mjs): eitiProduction('Angola', { log }) → eitiFields(prod, units, totals)
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchRetry, isMain } from './lib.mjs';

export const BASE = 'https://eiti-database.eiti.org/eiti_database/view_project_production.json';
const CACHE = path.resolve('.cache/eiti');
/** Rows committed with the code (scripts/data/eiti/<country>.json), for when the database refuses the build server
 * (it answers 403 to GitHub's runners) and no cache is there; refresh with `node scripts/eiti.mjs --snapshot`. */
const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'eiti');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const BBL_PER_SM3 = 6.2898;
const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** "Bloco 15/06" → "15/06", "Bloco 14 K" / "Block 14K" → "14K", "FS/FST" → "FS/FST"; null for what is no block (Angola LNG). */
export function blockKey(name) {
  const s = String(name ?? '').trim();
  const m = s.match(/^(?:bloco|block)\s+(\d+(?:\s*\/\s*\d+)?(?:\s*[a-z]\b)?)/i);
  if (m) return m[1].replace(/\s+/g, '').toUpperCase();
  if (/\blng\b/i.test(s)) return null;
  return s.toUpperCase();
}

/** A GEM unit's block: its own name ("Block 17 Oil and Gas Project"), else ALIASES by field name. */
export const ALIASES = {
  angola: {
    // GEM lists these with owners that differ from their block's project
    plutonio: '18', cromio: '18', platina: '18', paixao: '18', galio: '18',
    lianzi: '14K', begonia: '17/06', 'kizomba c': '15', olombendo: '15/06',
    'benguela belize-lobito tomboco': '14',
    // Block 32 (Kaombo) has no project unit in GEM
    kaombo: '32', gindungo: '32', mostarda: '32', canela: '32', caril: '32', gengibre: '32', louro: '32',
  },
};
/** Units that stand for a whole block (or most of it) under another name, like GEM's "Block N" projects. */
export const PROJECTS = { angola: { 'greater plutonio': '18' } };

const fieldName = (n) => String(n ?? '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+(oil and gas|oil|gas)\s+(field|project|phase)$/i, '').replace(/\s+(field|project|phase)$/i, '').trim();
const ownerSet = (owners) => String(owners ?? '').replace(/\s*\[[^\]]*\]/g, '').split(';').map((s) => s.trim().toLowerCase()).filter(Boolean).sort().join('; ');

/**
 * EITI rows → the latest year's production per block:
 *   { year, blocks: Map(block → { name, oil: MSm³/y, gas: GSm³/y }) } – gas reported in Sm³ o.e. is 1000 Sm³ gas per Sm³ o.e.
 */
export function eitiBlocks(rows) {
  const crude = rows.filter((r) => /crude oil/i.test(r.commodity_name ?? '') && r.production_volume > 0);
  if (!crude.length) return { year: null, blocks: new Map() };
  const year = Math.max(...crude.map((r) => r.year));
  const blocks = new Map();
  const add = (r, kind, v) => {
    const k = blockKey(r.project_name);
    if (!k) return;
    // "FS/FST" for gas is the onshore FS and FST blocks together
    const b = blocks.get(k) ?? { name: r.project_name, oil: 0, gas: 0 };
    b[kind] += v;
    blocks.set(k, b);
  };
  for (const r of rows) {
    if (r.year !== year || !(r.production_volume > 0)) continue;
    const unit = String(r.production_unit ?? '').toLowerCase();
    if (/crude oil/i.test(r.commodity_name ?? '')) {
      if (unit === 'barrels') add(r, 'oil', r.production_volume / BBL_PER_SM3 / 1e6);
      else if (unit === 'sm3') add(r, 'oil', r.production_volume / 1e6);
    } else if (/natural gas/i.test(r.commodity_name ?? '')) {
      if (unit === 'sm3 o.e.') add(r, 'gas', r.production_volume / 1e6);
      else if (unit === 'sm3') add(r, 'gas', r.production_volume / 1e9);
    }
  }
  for (const b of blocks.values()) Object.assign(b, { oil: r6(b.oil), gas: r6(b.gas) });
  return { year, blocks };
}

/** All of a country's EITI project production rows (cached in .cache/eiti; when the database cannot be read the cache
 * is used, else the snapshot committed in scripts/data/eiti). */
export async function eitiProduction(country, { log = null } = {}) {
  await mkdir(CACHE, { recursive: true });
  const file = path.join(CACHE, `${country.toLowerCase().replace(/[^a-z]+/g, '-')}.json`);
  let rows;
  try {
    rows = [];
    let url = `${BASE}?${new URLSearchParams({ country_name: country, _shape: 'objects', _size: 'max' })}`;
    for (let page = 0; url && page < 50; page++) {
      const r = await fetchRetry(url, { headers: UA });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      const j = await r.json();
      rows.push(...j.rows);
      url = j.next_url ? j.next_url.replace(/^http:/, 'https:') : null;
    }
    if (!rows.length) throw new Error(`no rows for ${country}`);
    await writeFile(file, JSON.stringify(rows));
  } catch (e) {
    const snapshot = path.join(SNAPSHOT, path.basename(file));
    const from = existsSync(file) ? file : existsSync(snapshot) ? snapshot : null;
    if (!from) throw e;
    log?.(`EITI database not read (${e.message}) – using the ${from === file ? 'cached' : 'committed'} rows (${path.relative(process.cwd(), from)})`);
    rows = JSON.parse(await readFile(from, 'utf8'));
  }
  return { country, rows, ...eitiBlocks(rows) };
}

/**
 * What the EITI's blocks do to GEM's units of one country (`units`: { name, owners, status, oil, gas } – GEM's names,
 * owner lists, statuses and estimates in MSm³ / GSm³ a year, compared by identity; `totals`: the country's production
 * today { oil: MSm³/y, gas: GSm³/y, year } or null to keep the EITI year's volumes):
 *   reported  unit → { monthly, oil12, gas12, last12, months, to, block, share, role } for every unit in a block
 *   blocks    block → { oil, gas, units } after scaling; unmatched: EITI blocks without a GEM unit
 */
export function eitiFields({ country = 'Angola', year, blocks }, units, totals = null) {
  const aliases = ALIASES[country.toLowerCase()] ?? {};
  const eitiOil = [...blocks.values()].reduce((t, b) => t + b.oil, 0);
  const eitiGas = [...blocks.values()].reduce((t, b) => t + b.gas, 0);
  const fOil = totals?.oil > 0 && eitiOil > 0 ? totals.oil / eitiOil : 1;
  const fGas = totals?.gas > 0 && eitiGas > 0 ? totals.gas / eitiGas : 1;
  const refYear = totals?.year ?? year;
  const to = `${refYear}-12`;

  // a unit's block: "Block 17 …" by name; else an alias; else the block project with the same owners
  const projects = PROJECTS[country.toLowerCase()] ?? {};
  const projectOf = new Map();
  for (const u of units) {
    const m = fieldName(u.name).match(/^block\s+(\S+)$/i);
    const k = m ? m[1].toUpperCase() : projects[fieldName(u.name).toLowerCase()];
    if (k) projectOf.set(u, k);
  }
  const byOwners = new Map([...projectOf].map(([u, k]) => [ownerSet(u.owners), k]));
  const blockOf = (u) => projectOf.get(u) ?? aliases[fieldName(u.name).toLowerCase()] ?? byOwners.get(ownerSet(u.owners)) ?? null;

  const members = new Map();
  for (const u of units) {
    const k = blockOf(u);
    if (!k) continue;
    if (!members.has(k)) members.set(k, []);
    members.get(k).push(u);
  }

  const reported = new Map();
  const outBlocks = new Map();
  const unmatched = [];
  const flat = (oil, gas) => Array.from({ length: 12 }, (_, i) => ({ y: refYear, m: i + 1, oil: r6(oil / 12), gas: r6(gas / 12), ngl: null, cond: null, oe: r6((oil + gas) / 12), water: null }));
  const rep = (u, k, oil, gas, share, role) =>
    reported.set(u, { monthly: flat(oil, gas), oil12: r6(oil), gas12: r6(gas), last12: r6(oil + gas), months: 12, to, block: k, eitiYear: year, scaled: !!totals, share: r6(share), role });

  for (const [k, list] of members) {
    const b = blocks.get(k);
    if (!b) {
      // a block the EITI reports nothing for in its latest year (not producing then): GEM's units keep their estimates
      continue;
    }
    const oil = b.oil * fOil, gas = b.gas * fGas;
    // the producing fields carry the block's production; the block project itself only when no field of it produces
    const fields = list.filter((u) => !projectOf.has(u) && /operat/i.test(u.status ?? ''));
    const takers = fields.length ? fields : list.filter((u) => projectOf.has(u));
    const est = takers.map((u) => (u.oil || 0) + (u.gas || 0));
    const known = est.filter((v) => v > 0);
    const avg = known.length ? known.reduce((t, v) => t + v, 0) / known.length : 1;
    const w = est.map((v) => v || avg);
    const sum = w.reduce((t, v) => t + v, 0);
    takers.forEach((u, i) => rep(u, k, (oil * w[i]) / sum, (gas * w[i]) / sum, w[i] / sum, 'field'));
    for (const u of list) if (!reported.has(u)) rep(u, k, 0, 0, 0, projectOf.has(u) ? 'project' : 'idle');
    outBlocks.set(k, { name: b.name, oil: r6(oil), gas: r6(gas), units: takers.length });
  }
  for (const [k, b] of blocks) if (!members.has(k)) unmatched.push({ block: k, name: b.name, oil: r6(b.oil * fOil), gas: r6(b.gas * fGas) });
  return { reported, blocks: outBlocks, unmatched, year, to, scaled: !!totals, factor: { oil: r6(fOil), gas: r6(fGas) } };
}

// `node scripts/eiti.mjs --snapshot [Country]`: read the database and write its rows to scripts/data/eiti
if (isMain(import.meta.url) && process.argv.includes('--snapshot')) {
  const country = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'Angola';
  const { rows, year, blocks } = await eitiProduction(country, { log: console.log });
  await mkdir(SNAPSHOT, { recursive: true });
  const out = path.join(SNAPSHOT, `${country.toLowerCase().replace(/[^a-z]+/g, '-')}.json`);
  await writeFile(out, `[${rows.map((r) => JSON.stringify(r)).join(',\n')}]\n`);
  console.log(`${out}: ${rows.length} rows, latest year ${year}, ${blocks.size} blocks`);
}
