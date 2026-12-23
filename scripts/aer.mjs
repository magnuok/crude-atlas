/**
 * Alberta oil sands production reported to the Alberta Energy Regulator (AER):
 *   ST39  Alberta Mineable Oil Sands Plant Statistics – monthly balance per plant; the mines' crude bitumen
 *         production (m³ a month). GEM has almost none of the mines (~1.7 Mb/d).
 *   ST53  Alberta In Situ Oil Sands Production Summary – bitumen per scheme (m³ a day, monthly), by approval
 *         number; GEM's in-situ units carry the approval number in their names ("8558BBB/Cold Lake Oil Asset").
 * Used by scripts/fetch-gem.mjs for the Canada region (MINES below are added as fields, GEM's in-situ units get the
 * reported monthly production). The current year's and the previous year's workbooks give the last 12 months.
 *
 * Licence: AER copyright – free for non-commercial use with the AER named as the source; commercial redistribution
 * needs the AER's written permission (docs/LICENSING.md).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fetchRetry } from './lib.mjs';
import { readXls } from './xls.mjs';

const BASE = 'https://www.aer.ca';
const PAGES = { st39: `${BASE}/data-and-performance-reports/statistical-reports/st39`, st53: `${BASE}/data-and-performance-reports/statistical-reports/st53` };
const CACHE = path.resolve('.cache/aer');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * The oil sands mines by AER facility code: where they are (the plant, from OGIM's AER facility points), who owns them
 * (names as Global Energy Monitor writes them; the first owner operates), and the GEM units that stand for the mine –
 * the AER approval token GEM puts in front of the unit name. A mine that appears in ST39 without an entry here is
 * logged and left out – add it.
 */
const CNRL = [['Canadian Natural Resources Ltd', 100]];
const SUNCOR = [['Suncor Energy Inc', 100]];
const SYNCRUDE = [['Suncor Energy Inc', 58.74], ['Imperial Oil Ltd', 25], ['China Petrochemical Corp', 9.03], ['CNOOC Ltd', 7.23]];
export const MINES = {
  ABOS0093231: { name: 'Horizon Oil Sands', coords: [-111.743, 57.339], owners: CNRL },
  ABOS0077303: { name: 'Muskeg River Mine', coords: [-111.5, 57.252], owners: CNRL },
  ABOS0098351: { name: 'Jackpine Mine', coords: [-111.43, 57.27], owners: CNRL },
  // GEM's "10781O/Fort Hills/Kearl Lake" unit (start 2018, no production, a placeholder point) is Fort Hills
  ABOS0104948: { name: 'Fort Hills', coords: [-111.608, 57.346], owners: SUNCOR, gem: ['10781O'] },
  ABOS0101871: { name: 'Kearl', coords: [-111.073, 57.397], owners: [['Imperial Oil Ltd', 70.96], ['Exxon Mobil Corp', 29.04]], gem: ['10829L'] },
  ABOS0077189: { name: 'Suncor Base Mine', coords: [-111.297, 56.946], owners: SUNCOR },
  ABOS0077533: { name: 'Syncrude Mildred Lake', coords: [-111.538, 57.063], owners: SYNCRUDE },
  ABOS0080249: { name: 'Syncrude Aurora', coords: [-111.136, 57.121], owners: SYNCRUDE },
};

const text = (v) => (v == null ? '' : String(v).trim());
const isBlank = (row, from = 1) => row.slice(from).every((v) => text(v) === '');

/** ST39: [{ facility, name, operator, monthly: [{ y, m, m3 }] }] – crude bitumen production of the plants that mine oil sands. */
export function st39Mines(rows) {
  const plants = [];
  let plant = null, section = null, year = null;
  for (const row of rows) {
    const a = text(row[0]);
    const head = /^(.*?) - (ABOS\d+) (.*)$/.exec(a);
    if (head && isBlank(row)) {
      plant = { facility: head[2], name: head[3].trim(), operator: head[1].trim(), mines: false, monthly: [] };
      plants.push(plant);
      continue;
    }
    if (!plant) continue;
    if (a && isBlank(row)) { section = a; continue; }
    if (text(row[1]) === 'January') { year = Number(row[13]) || year; continue; }
    if (section === 'Oil Sands (tonnes)') plant.mines = true;
    if (section === 'Crude Bitumen (m³)' && a === 'Production' && year) {
      for (let m = 1; m <= 12; m++) {
        const v = Number(row[m]);
        if (v > 0) plant.monthly.push({ y: year, m, m3: v });
      }
    }
  }
  return plants.filter((p) => p.mines && p.monthly.length).map(({ mines, ...p }) => p);
}

/** ST53: [{ approval, name, operator, area, method, monthly: [{ y, m, m3d }] }] – rows of one approval number added up. */
export function st53Schemes(rows) {
  const title = rows.flat().map(text).find((v) => /ST-53 \d{4}/.test(v));
  const year = Number(/ST-53 (\d{4})/.exec(title ?? '')?.[1]);
  const hi = rows.findIndex((r) => text(r[0]) === 'Operator');
  if (!year || hi < 0) throw new Error('ST53: no title year or header row – format changed?');
  const header = rows[hi].map(text);
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`ST53: no "${name}" column – format changed?`);
    return i;
  };
  const c = { operator: col('Operator'), name: col('Scheme Name'), area: col('Area'), approval: col('Approval Number'), method: col('Recovery Method') };
  const cols = header.map((h, i) => [MONTHS.findIndex((m) => m.startsWith(h) && h.length === 3) + 1, i]).filter(([m]) => m > 0);
  const by = new Map();
  for (const row of rows.slice(hi + 1)) {
    const approval = /^(\d+)/.exec(text(row[c.approval]))?.[1];
    if (!approval) continue;
    const s = by.get(approval) ?? { approval, name: text(row[c.name]), operator: text(row[c.operator]), area: text(row[c.area]), method: text(row[c.method]), rates: new Map() };
    for (const [m, i] of cols) {
      const v = Number(row[i]);
      if (v > 0) s.rates.set(m, (s.rates.get(m) ?? 0) + v);
    }
    by.set(approval, s);
  }
  return [...by.values()].map(({ rates, ...s }) => ({ ...s, monthly: [...rates].sort((a, b) => a[0] - b[0]).map(([m, v]) => ({ y: year, m, m3d: Math.round(v * 100) / 100 })) }));
}

// ---- into GEM's Canada region ---------------------------------------------------------------

const BBL_PER_M3 = 6.2898;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const fieldMonth = (y, m, m3) => ({ y, m, oil: r6(m3 / 1e6), gas: 0, ngl: null, cond: null, oe: r6(m3 / 1e6), water: null });
const mi = (x) => x.y * 12 + x.m - 1;
/** The newest month of a report's lists and a function that sums a list's oil over the 12 months up to it. */
function window12(lists) {
  const end = Math.max(...lists.flat().map(mi));
  const to = Number.isFinite(end) ? `${Math.floor(end / 12)}-${String((end % 12) + 1).padStart(2, '0')}` : null;
  return { to, last12: (monthly) => r6(monthly.filter((x) => mi(x) > end - 12).reduce((t, x) => t + x.oil, 0)) };
}

/** "Cenovus Energy Inc. (¹)" → "Cenovus Energy": the AER's operator without footnote marks and legal form, as GEM names operators. */
export function operatorName(s) {
  const name = text(s).replace(/\s*\([^)]*\)\s*$/, '').replace(/[\s,]+(Limited|Ltd\.?|Inc\.?|Corp\.?|Corporation|ULC)$/i, '').trim();
  return name || null;
}

/** "10419Hh/Athabasca Oil and Gas Asset (Alberta, Canada)" → "10419": GEM names its in-situ units after the AER approval. */
export const approvalOf = (name) => /^(\d{4,5})[A-Za-z]*\//.exec(name ?? '')?.[1] ?? null;

/**
 * What the AER reports does to GEM's Canada units (`units`: GEM feature properties, compared by identity):
 *   insitu    unit → { scheme, monthly, last12, to }  reported bitumen of the unit's approval, monthly in MSm³ (one unit per approval:
 *                                         the one with the largest GEM estimate; scripts/overlaps.mjs marks GEM's other
 *                                         units of that approval as parts of it)
 *   replaced  units that stand for a mine (MINES[..].gem) – left out, the mine replaces them
 *   mines     the ST39 mines with their MINES entry and monthly production in MSm³ (also last12, to)
 *   last12 is MSm³ over the 12 months up to `to`, the report's newest month (a scheme that has stopped counts 0)
 *   unknownMines, unmatched  mines missing from MINES, schemes without a GEM unit (with kb/d over the last 12 months)
 */
export function aerFields({ mines, schemes }, units) {
  const byApproval = new Map();
  for (const u of units) {
    const a = approvalOf(u.PipelineName);
    if (!a) continue;
    const best = byApproval.get(a);
    if (!best || (Number(u.ProdOil) || 0) > (Number(best.ProdOil) || 0)) byApproval.set(a, u);
  }
  const insitu = new Map(), unmatched = [];
  const inSitu = window12(schemes.map((s) => s.monthly));
  for (const s of schemes) {
    const u = byApproval.get(s.approval);
    const monthly = s.monthly.map((x) => fieldMonth(x.y, x.m, x.m3d * daysIn(x.y, x.m)));
    if (u) insitu.set(u, { scheme: s, monthly, last12: inSitu.last12(monthly), to: inSitu.to });
    else {
      const last = s.monthly.slice(-12);
      unmatched.push({ ...s, kbd: last.length ? (last.reduce((t, x) => t + x.m3d, 0) / last.length) * BBL_PER_M3 / 1000 : 0 });
    }
  }
  const gemTokens = Object.values(MINES).flatMap((m) => m.gem ?? []);
  const replaced = new Set(units.filter((u) => gemTokens.some((t) => String(u.PipelineName ?? '').startsWith(`${t}/`))));
  const known = mines.filter((m) => MINES[m.facility]);
  const mined = window12(known.map((m) => m.monthly));
  return {
    insitu,
    replaced,
    mines: known.map((m) => {
      const monthly = m.monthly.map((x) => fieldMonth(x.y, x.m, x.m3));
      return { ...MINES[m.facility], facility: m.facility, aerName: m.name, monthly, last12: mined.last12(monthly), to: mined.to };
    }),
    unknownMines: mines.filter((m) => !MINES[m.facility]),
    unmatched,
  };
}

// ---- download ------------------------------------------------------------------------------

/** The workbook links on a report page: the current one and the yearly ones. */
async function workbookLinks(page, pattern) {
  const r = await fetchRetry(page, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' } });
  if (!r.ok) throw new Error(`${page}: HTTP ${r.status}`);
  const html = await r.text();
  return [...new Set([...html.matchAll(/href="([^"]+\.xls)"/g)].map((m) => m[1]).filter((h) => pattern.test(h)))].map((h) => new URL(h, BASE).href);
}

/** A workbook, cached for a week. */
async function workbook(url, log) {
  const file = path.join(CACHE, path.basename(new URL(url).pathname));
  if (!existsSync(file) || Date.now() - (await stat(file)).mtimeMs > 7 * 86400e3) {
    log?.(`downloading ${url}`);
    const r = await fetchRetry(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' } });
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
  }
  return readXls(await readFile(file));
}

const mergeMonthly = (lists) => {
  const by = new Map();
  for (const list of lists) for (const x of list) by.set(`${x.y}-${x.m}`, x); // later lists (newer workbooks) win
  return [...by.values()].sort((a, b) => a.y - b.y || a.m - b.m);
};

/** Mines (ST39) and in-situ schemes (ST53) of the current and the previous year, months merged. */
export async function oilSands({ log = null } = {}) {
  const st39Links = await workbookLinks(PAGES.st39, /ST39(-\d{4})?\.xls$/);
  const st53Links = await workbookLinks(PAGES.st53, /ST53_(Current|\d{4})(-12)?\.xls$/);
  const thisYear = new Date().getUTCFullYear();
  const pick = (links, re) => links.filter((l) => { const y = re.exec(l)?.[1]; return !y || Number(y) >= thisYear - 1; });
  // oldest first, the current workbook last
  const order = (links) => links.sort((a, b) => (/\d{4}/.exec(path.basename(a))?.[0] ?? '9999').localeCompare(/\d{4}/.exec(path.basename(b))?.[0] ?? '9999'));
  const st39Files = order(pick(st39Links, /ST39-(\d{4})\.xls$/));
  const st53Files = order(pick(st53Links, /ST53_(\d{4})/));
  if (!st39Files.length || !st53Files.length) throw new Error('AER: no ST39/ST53 workbooks found on the report pages – links changed?');

  const mines = new Map();
  for (const url of st39Files) {
    const sheet = (await workbook(url, log)).find((s) => /ST39/i.test(s.name));
    for (const p of st39Mines(sheet?.rows ?? [])) {
      const m = mines.get(p.facility) ?? { ...p, monthly: [] };
      m.monthly = mergeMonthly([m.monthly, p.monthly]);
      mines.set(p.facility, { ...p, monthly: m.monthly });
    }
  }
  const schemes = new Map();
  for (const url of st53Files) {
    const sheet = (await workbook(url, log)).find((s) => s.name === 'BITUMEN');
    for (const s of st53Schemes(sheet?.rows ?? [])) {
      const t = schemes.get(s.approval) ?? { ...s, monthly: [] };
      schemes.set(s.approval, { ...s, monthly: mergeMonthly([t.monthly, s.monthly]) });
    }
  }
  return { mines: [...mines.values()], schemes: [...schemes.values()], files: [...st39Files, ...st53Files] };
}
