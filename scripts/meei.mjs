/**
 * Trinidad and Tobago – the Ministry of Energy and Energy Industries' (MEEI) Consolidated Monthly Bulletins: one Excel
 * workbook per year (republished as months are added, e.g. "MEEI-Consolidated-Monthly-Bulletins_January-June-2026-
 * 16-10-2026.xlsx"), linked from a post per year under https://www.energy.gov.tt/category/publications/energy-industry-bulletins/.
 *   Table 1A  crude oil and condensate production, barrels per day, one row per month, one column per company
 *             (Shell split into East Coast / North Coast / Central Block, Heritage "HPCL" into offshore and land areas)
 *   Table 3A  natural gas production, million standard cubic feet per day, one row per company, one column per month
 *
 * The bulletins report companies, not fields. meeiFields() spreads each company's volume over the GEM units it operates
 * of that kind (oil or gas), in proportion to GEM's latest estimates – a unit without one counts as the operator's average
 * field: the country's and each
 * operator's production are the reported ones, the split between an operator's fields is an approximation – every field
 * note says so. The bulletins cover all of the country's production, so a unit no company is matched to gets none.
 * Volumes of companies without a GEM unit (Heritage's onshore areas, small onshore operators) are logged and left out.
 *
 * Licence: the MEEI's Terms of Use – "For all purposes – commercial and otherwise – ONLY the statistics found at this
 * website can be reproduced in its entirety, with an acknowledgement of the source of the data" (docs/LICENSING.md).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchRetry, isMain } from './lib.mjs';
import { readXlsx } from './xlsx.mjs';

const BASE = 'https://www.energy.gov.tt';
export const PAGES = [`${BASE}/category/publications/energy-industry-bulletins/`, `${BASE}/?s=consolidated+monthly+bulletins`];
const CACHE = path.resolve('.cache/meei');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const BBL_PER_SM3 = 6.2898;
const M3_PER_FT3 = 0.0283168;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const text = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
const mi = (x) => x.y * 12 + x.m - 1;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Excel serial day → { y, m } */
export function excelMonth(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 30000 || n > 80000) return null;
  const d = new Date(Date.UTC(1899, 11, 30) + n * 86400e3);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
}

// ---- finding the workbooks ------------------------------------------------------------------

/** Links to the yearly bulletin posts on a listing page. */
export function postLinks(html) {
  return [...new Set([...html.matchAll(/href="(https:\/\/www\.energy\.gov\.tt\/meei-consolidated-monthly-bulletins[^"#?]*)"/gi)].map((m) => m[1]))];
}

/**
 * A workbook link → { url, year, through } from its file name ("…_January-June-2026-16-10-2026.xlsx" → year 2026,
 * through June; "…January-December-2024-Amended-28-Nov-2025.xlsx" → 2024, through December); null if not a bulletin.
 */
export function workbookOf(url) {
  const name = decodeURIComponent(path.basename(url));
  if (!/Consolidated-Monthly-Bulletins/i.test(name) || !/\.xlsx$/i.test(name)) return null;
  const m = /January(?:-([A-Za-z]+))?-(\d{4})/i.exec(name);
  if (!m) return null;
  const through = m[1] ? MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3))) + 1 : 1;
  if (through < 1) return null;
  return { url, year: Number(m[2]), through, name };
}

/** The newest workbook per year among `links` (the one that runs furthest; a later upload wins a tie). */
export function newestPerYear(links) {
  const by = new Map();
  for (const w of links.map(workbookOf).filter(Boolean)) {
    const prev = by.get(w.year);
    if (!prev || w.through > prev.through || (w.through === prev.through && w.url > prev.url)) by.set(w.year, w);
  }
  return [...by.values()].sort((a, b) => a.year - b.year);
}

// ---- reading them ---------------------------------------------------------------------------

/** Table 1A rows → [{ company, area, y, m, bpd }] (company and area columns from the two header rows; totals dropped). */
export function oilTable(rows) {
  const hi = rows.findIndex((r) => /^month$/i.test(text(r[0])));
  if (hi < 0) throw new Error('MEEI table 1A: no "Month" header');
  const top = rows[hi], sub = rows[hi + 1] ?? [];
  const cols = [];
  let company = '';
  for (let i = 1; i < top.length; i++) {
    if (text(top[i])) company = text(top[i]);
    if (!company || /total/i.test(company)) continue;
    cols.push({ i, company, area: text(sub[i]) });
  }
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const at = excelMonth(r[0]);
    if (!at) continue;
    for (const c of cols) {
      const v = Number(r[c.i]);
      if (Number.isFinite(v) && v > 0) out.push({ company: c.company, area: c.area, ...at, bpd: v });
    }
  }
  return out;
}

/** Table 3A rows → [{ company, y, m, mmscfd }] (stops at the TOTAL row). */
export function gasTable(rows) {
  const hi = rows.findIndex((r) => /^company$/i.test(text(r[0])));
  if (hi < 0) throw new Error('MEEI table 3A: no "COMPANY" header');
  const months = rows[hi].map(excelMonth);
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const company = text(r[0]);
    if (!company || /^total/i.test(company)) break;
    months.forEach((at, i) => {
      const v = Number(r[i]);
      if (at && Number.isFinite(v) && v > 0) out.push({ company, ...at, mmscfd: v });
    });
  }
  return out;
}

async function fetchText(url) {
  const r = await fetchRetry(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

/** The tables read last, kept in .cache/meei and committed in scripts/data/meei (`node scripts/meei.mjs --snapshot`):
 * the ministry's site serves GitHub's runners a page without the bulletins' links. */
const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'meei', 'production.json');
const LAST = path.join(CACHE, 'production.json');

/** meeiTables, or – when the site cannot be read – the tables read last (cache, else the committed snapshot). */
export async function meeiProduction({ log = null, years = 2 } = {}) {
  try {
    const out = await meeiTables({ log, years });
    await writeFile(LAST, JSON.stringify(out));
    return out;
  } catch (e) {
    const from = existsSync(LAST) ? LAST : existsSync(SNAPSHOT) ? SNAPSHOT : null;
    if (!from) throw e;
    const out = JSON.parse(await readFile(from, 'utf8'));
    log?.(`MEEI bulletins not read (${e.message}) – using the ${from === LAST ? 'cached' : 'committed'} tables (${out.files.join(', ')})`);
    return out;
  }
}

/** The workbooks of the last `years` years, cached (re-fetched when a newer upload of the year appears). → { oil, gas, files } */
export async function meeiTables({ log = null, years = 2 } = {}) {
  const posts = new Set();
  for (const page of PAGES) {
    try {
      for (const p of postLinks(await fetchText(page))) posts.add(p);
    } catch (e) {
      log?.(`WARNING MEEI ${page}: ${e.message}`);
    }
  }
  const links = [];
  for (const post of posts) {
    try {
      links.push(...[...(await fetchText(post)).matchAll(/href="([^"]+\.xlsx)"/gi)].map((m) => new URL(m[1], BASE).href));
    } catch (e) {
      log?.(`WARNING MEEI ${post}: ${e.message}`);
    }
  }
  const thisYear = Math.max(0, ...newestPerYear(links).map((w) => w.year));
  const books = newestPerYear(links).filter((w) => w.year > thisYear - years);
  if (!books.length) throw new Error(`no Consolidated Monthly Bulletin workbook found on ${PAGES[0]} – page changed?`);
  await mkdir(CACHE, { recursive: true });
  const out = { oil: [], gas: [], files: [] };
  for (const w of books) {
    const file = path.join(CACHE, w.name);
    if (!existsSync(file) || (await stat(file)).size < 10_000) {
      log?.(`downloading ${w.name}`);
      const r = await fetchRetry(w.url, { headers: UA });
      if (!r.ok) throw new Error(`${w.url}: HTTP ${r.status}`);
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
    }
    const wb = readXlsx(await readFile(file));
    const sheet = (re) => wb.get([...wb.keys()].find((k) => re.test(k.trim())));
    // only the months the workbook covers (later columns are zero placeholders)
    const inYear = (x) => x.y === w.year && x.m <= w.through;
    out.oil.push(...oilTable(sheet(/^1A$/)).filter(inYear));
    out.gas.push(...gasTable(sheet(/^3A/)).filter(inYear));
    out.files.push(w.name);
  }
  return out;
}

// ---- into GEM's units -----------------------------------------------------------------------

/**
 * Bulletin companies → which GEM units they operate: `gem` tests a unit's GEM operator, `unit` names one unit.
 * Shell's Central Block went to Touchstone in May 2025; Woodside's Angostura and Ruby to Perenco in July 2025;
 * Heritage's ("HPCL") offshore production is the Soldado fields; DeNovo is Proman's.
 */
export const COMPANIES = [
  { test: /^SHELL$/i, area: /central/i, gem: /touchstone/i },
  { test: /^SHELL$/i, gem: /\bshell\b|\bbg group\b/i },
  { test: /^BPTT$|^BP\b/i, gem: /\bbp\b/i },
  { test: /^EOG\b/i, gem: /\beog\b/i },
  { test: /^PEREN(CO)?$|^WOODSIDE$|^BHP/i, gem: /perenco/i },
  { test: /^TETL$|^TOUCHSTONE/i, gem: /touchstone/i },
  { test: /^PROMAN|^DENOVO/i, gem: /proman|denovo/i },
  { test: /^HPCL \(OFFSHORE\)$/i, unit: /^soldado/i },
];

const companyOf = (company, area = '') => COMPANIES.find((c) => c.test.test(company) && (!c.area || c.area.test(area))) ?? null;
const KIND = { oil: /oil/i, gas: /gas/i };

/**
 * What the bulletins do to GEM's units of Trinidad and Tobago (`units`: GEM feature properties with `name`, `operator`,
 * `hc`, GEM's estimates `oil` / `gas` (MSm³ / GSm³ a year) and `idle` for a field that has not started or has stopped –
 * it gets nothing –, compared by identity):
 *   reported  unit → { monthly, oil12, gas12, last12, months, to, companies: [{ company, oilShare, gasShare }] } – every unit
 *   unmatched companies without a GEM unit, with bbl/d and MMcf/d over the same months
 */
export function meeiFields({ oil, gas }, units) {
  const all = [...oil.map((r) => ({ ...r, kind: 'oil' })), ...gas.map((r) => ({ ...r, kind: 'gas' }))];
  const end = Math.max(...all.map(mi));
  if (!Number.isFinite(end)) return { reported: new Map(), unmatched: [], to: null, months: 0 };
  const to = `${Math.floor(end / 12)}-${String((end % 12) + 1).padStart(2, '0')}`;
  const start = Math.max(end - 11, Math.min(...all.map(mi)));
  const months = end - start + 1;

  /** the units a company's oil or gas goes to, with weights summing to 1 */
  // units a rule names directly (Soldado) are not also an operator's
  const named = new Set(units.filter((u) => COMPANIES.some((c) => c.unit?.test(u.name))));
  const shares = (rule, kind) => {
    const mine = units.filter((u) => !u.idle && (rule.unit ? rule.unit.test(u.name) : !named.has(u) && rule.gem.test(u.operator ?? '')));
    const ofKind = mine.filter((u) => KIND[kind].test(u.hc ?? ''));
    const list = ofKind.length ? ofKind : mine;
    // GEM's estimate where it has one; a unit without one counts as the operator's average field
    const est = list.map((u) => (kind === 'oil' ? u.oil : u.gas) || 0);
    const known = est.filter((v) => v > 0);
    const avg = known.length ? known.reduce((t, v) => t + v, 0) / known.length : 1;
    const w = est.map((v) => v || avg);
    const sum = w.reduce((t, v) => t + v, 0);
    return list.map((u, i) => [u, w[i] / sum]);
  };

  const per = new Map(units.map((u) => [u, { months: new Map(), companies: new Map() }]));
  const unmatched = new Map();
  for (const r of all) {
    const rule = companyOf(r.company, r.area);
    const sh = rule ? shares(rule, r.kind) : [];
    const days = daysIn(r.y, r.m);
    const vol = r.kind === 'oil' ? (r.bpd * days) / BBL_PER_SM3 / 1e6 : (r.mmscfd * 1e6 * M3_PER_FT3 * days) / 1e9;
    if (!sh.length) {
      if (mi(r) < start) continue;
      const k = `${r.company}${r.area ? ` ${r.area}` : ''}`;
      const u = unmatched.get(k) ?? { company: k, bpd: 0, mmcfd: 0 };
      if (r.kind === 'oil') u.bpd += r.bpd / months;
      else u.mmcfd += r.mmscfd / months;
      unmatched.set(k, u);
      continue;
    }
    for (const [u, w] of sh) {
      const p = per.get(u);
      const k = mi(r);
      if (!p.months.has(k)) p.months.set(k, { y: r.y, m: r.m, oil: 0, gas: 0, ngl: null, cond: null, oe: 0, water: null });
      p.months.get(k)[r.kind] += vol * w;
      const c = p.companies.get(r.company) ?? { company: r.company, oil: 0, gas: 0 };
      if (mi(r) >= start) c[r.kind] = Math.max(c[r.kind], w);
      p.companies.set(r.company, c);
    }
  }

  const reported = new Map();
  for (const [u, p] of per) {
    const monthly = [...p.months.values()].sort((a, b) => mi(a) - mi(b)).map((e) => ({ ...e, oil: r6(e.oil), gas: r6(e.gas), oe: r6(e.oil + e.gas) }));
    const year = monthly.filter((e) => mi(e) >= start);
    const scale = 12 / months;
    const oil12 = r6(year.reduce((t, e) => t + e.oil, 0) * scale), gas12 = r6(year.reduce((t, e) => t + e.gas, 0) * scale);
    const companies = [...p.companies.values()].filter((c) => c.oil > 0 || c.gas > 0).map((c) => ({ company: c.company, oilShare: r6(c.oil), gasShare: r6(c.gas) }));
    reported.set(u, { monthly, oil12, gas12, last12: r6(oil12 + gas12), months, to, companies });
  }
  return { reported, unmatched: [...unmatched.values()], to, months };
}

// `node scripts/meei.mjs --snapshot`: read the bulletins and write their tables to scripts/data/meei
if (isMain(import.meta.url) && process.argv.includes('--snapshot')) {
  const out = await meeiTables({ log: console.log });
  await mkdir(path.dirname(SNAPSHOT), { recursive: true });
  await writeFile(SNAPSHOT, JSON.stringify(out));
  console.log(`${SNAPSHOT}: ${out.oil.length} oil and ${out.gas.length} gas rows from ${out.files.join(', ')}`);
}
