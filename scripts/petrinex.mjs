/**
 * Petrinex public data: the monthly volumes every battery in Alberta and Saskatchewan reports (Conventional Volumetric
 * Data, one CSV per province and month, https://www.petrinex.ca/public-data/). The production ("PROD") of oil,
 * condensate, gas and water at each battery, with the battery's legal location (Dominion Land Survey).
 *
 * Used by scripts/fetch-gem.mjs for the Canada region:
 *   - conventional batteries go to the GEM field (an AER field outline) they lie in, and replace GEM's estimate;
 *   - Alberta's oil sands batteries (in-situ, thermal and primary bitumen) are the AER's ST53 schemes (scripts/aer.mjs):
 *     those near a GEM unit the AER already reports are left to it, the rest – schemes GEM has no unit for – become
 *     units of their own here.
 *
 * Licence: Government of Alberta Crown copyright (Petrinex Terms of Use) – may be used, reproduced, stored or transmitted
 * for non-commercial purposes with the Crown copyright acknowledged; commercial use needs the Government of Alberta's
 * consent (docs/LICENSING.md).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { zipEntries } from './xlsx.mjs';
import { areaKm2, distKm, pointInGeometry, fetchRetry } from './lib.mjs';

export const API = 'https://www.petrinex.gov.ab.ca/publicdata/API/Files';
export const TERMS_URL = 'https://www.petrinex.ca/terms';
const CACHE = path.resolve('.cache/petrinex');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const KM_PER_MILE = 1.609344;
/** Longitude of the DLS meridians (W1 is the Principal Meridian). */
const MERIDIANS = { 1: -97.4579, 2: -102, 3: -106, 4: -110, 5: -114, 6: -118 };

/**
 * The centre of a legal subdivision (or of a section when `lsd` is missing) as [lon, lat]. Townships are six miles
 * square counted north from the 49th parallel, ranges six miles counted west from the meridian; sections and LSDs
 * snake from the south-east corner. Road allowances and correction lines are ignored: good to a kilometre or two.
 */
export function dlsPoint({ lsd, sec, twp, rge, mer }) {
  const M = MERIDIANS[mer];
  if (M == null || !(sec >= 1 && sec <= 36) || !(twp >= 1) || !(rge >= 1)) return null;
  const row = Math.floor((sec - 1) / 6), inRow = (sec - 1) % 6;
  const colE = row % 2 === 0 ? inRow : 5 - inRow; // columns counted from the township's east side
  let n = row + 0.5, e = colE + 0.5;
  if (lsd >= 1 && lsd <= 16) {
    const lr = Math.floor((lsd - 1) / 4), li = (lsd - 1) % 4;
    n = row + (lr + 0.5) / 4;
    e = colE + ((lr % 2 === 0 ? li : 3 - li) + 0.5) / 4;
  }
  const lat = 49 + (((twp - 1) * 6 + n) * KM_PER_MILE) / 111.2;
  const lon = M - (((rge - 1) * 6 + e) * KM_PER_MILE) / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
}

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

const PRODUCTS = { OIL: 'oil', COND: 'cond', GAS: 'gas', WATER: 'water' };

/**
 * A month's volumetric CSV → the batteries with production:
 *   [{ id, name, operator, kind, point: [lon, lat], oil, cond, gas, water }] – oil, condensate and water in m³, gas in 10³m³.
 * Only "PROD" at batteries (type BT) is production; receipts, deliveries and the plants downstream would count it again.
 */
export function parseVolumes(csv) {
  const lines = csv.split(/\r?\n/);
  const head = splitCsv(lines[0]).map((h) => h.trim());
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  const need = ['ReportingFacilityID', 'ReportingFacilityType', 'ActivityID', 'ProductID', 'Volume'];
  for (const n of need) if (col[n] == null) throw new Error(`Petrinex CSV without ${n}`);
  const out = new Map();
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.includes(',PROD,')) continue;
    const f = splitCsv(line);
    if (f[col.ActivityID] !== 'PROD' || f[col.ReportingFacilityType] !== 'BT') continue;
    const product = PRODUCTS[f[col.ProductID]];
    const v = Number(f[col.Volume]);
    if (!product || !(v > 0)) continue;
    const id = f[col.ReportingFacilityID];
    let b = out.get(id);
    if (!b) {
      const num = (k) => Number(f[col[k]]) || null;
      b = {
        id,
        name: (f[col.ReportingFacilityName] ?? '').trim(),
        operator: (f[col.OperatorName] ?? '').trim(),
        kind: (f[col.ReportingFacilitySubTypeDesc] ?? '').trim(),
        point: dlsPoint({ lsd: num('FacilityLegalSubdivision'), sec: num('FacilitySection'), twp: num('FacilityTownship'), rge: num('FacilityRange'), mer: num('FacilityMeridian') }),
        oil: 0, cond: 0, gas: 0, water: 0,
      };
      out.set(id, b);
    }
    b[product] += v;
  }
  return [...out.values()];
}

/** "2026-12-19" → the newest month whose reports are complete (two months back): { y: 2026, m: 10 }. */
export function newestMonth(today = new Date()) {
  const i = today.getUTCFullYear() * 12 + today.getUTCMonth() - 2;
  return { y: Math.floor(i / 12), m: (i % 12) + 1 };
}
const ym = ({ y, m }) => `${y}-${String(m).padStart(2, '0')}`;
const back = ({ y, m }, k) => { const i = y * 12 + m - 1 - k; return { y: Math.floor(i / 12), m: (i % 12) + 1 }; };

/**
 * The last `months` complete months for each province: { months: [{ prov, y, m, batteries }], to }.
 * Parsed months are cached in .cache/petrinex; the three newest are fetched again after a week (late filings).
 */
export async function petrinexProduction({ log = null, provinces = ['AB', 'SK'], months = 12, today = new Date() } = {}) {
  await mkdir(CACHE, { recursive: true });
  let end = newestMonth(today);
  const out = [];
  for (const prov of provinces) {
    for (let k = 0; k < months; k++) {
      const mo = back(end, k);
      const file = path.join(CACHE, `${prov}-${ym(mo)}.json`);
      const fresh = existsSync(file) && (k >= 3 || Date.now() - (await stat(file)).mtimeMs < 7 * 864e5);
      let batteries;
      if (fresh) batteries = JSON.parse(await readFile(file, 'utf8'));
      else {
        const url = `${API}/${prov}/Vol/${ym(mo)}/CSV`;
        try {
          log?.(`downloading ${url}`);
          const r = await fetchRetry(url, { headers: UA });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          // a zip holding a zip holding the CSV
          let buf = Buffer.from(await r.arrayBuffer());
          for (let depth = 0; depth < 3 && buf.readUInt32LE(0) === 0x04034b50; depth++) {
            const entries = zipEntries(buf);
            const name = [...entries.keys()].find((n) => /\.(csv|zip)$/i.test(n));
            if (!name) throw new Error('no CSV in the zip');
            buf = entries.get(name)();
          }
          batteries = parseVolumes(buf.toString('latin1'));
          await writeFile(file, JSON.stringify(batteries));
        } catch (e) {
          if (!existsSync(file)) throw new Error(`${prov} ${ym(mo)}: ${e.message}`);
          log?.(`Petrinex ${prov} ${ym(mo)} not read (${e.message}) – using the cached month`);
          batteries = JSON.parse(await readFile(file, 'utf8'));
        }
      }
      out.push({ prov, ...mo, batteries });
    }
  }
  return { months: out, to: ym(end) };
}

// ---- into GEM's units -----------------------------------------------------------------------

/** Alberta batteries that are oil sands schemes (in-situ, thermal, primary bitumen): the AER's ST53. */
export const OIL_SANDS = /oil sands|bitumen/i;
const MI = ({ y, m }) => y * 12 + m - 1;

/** "CENOVUS ENERGY INC." / "Cenovus Energy Inc. (¹)" → "cenovus energy": operators compared without legal forms. */
export function operatorKey(s) {
  return String(s ?? '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[.,&'’]/g, ' ')
    .replace(/\b(inc|ltd|limited|corp|corporation|ulc|co|company|partnership|lp|llc|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * What Petrinex does to GEM's Canada units:
 *   units     { geometry, name } – GEM's units of Alberta and Saskatchewan, outlines or points (compared by identity)
 *   aer       the AER's in-situ schemes: { matched: [{ name, operator }] (reported on a GEM unit), unmatched: [{ name, operator, approval }] }
 * Conventional batteries go to the GEM outline they lie in, else to the nearest one within `maxKm` (the legal location
 * is approximate, outlines are generalised; a unit GEM gives only a point is reached this way only). Alberta's oil sands batteries are the AER's: those of an operator without
 * any AER-reported GEM unit, or named after one of an operator's unmatched schemes, become new units, grouped per
 * operator within `nearKm`.
 * Returns
 *   reported  unit → { monthly, oil12, gas12, cond12, last12, months, to, batteries, operators: [{ company, share }] } – every unit
 *   schemes   [{ name, operator, point, approvals, monthly, oil12, gas12, last12, to, batteries, operators }]
 *   outside   conventional production farther than `maxKm` from any outline: { oil, gas } over the last 12 months, batteries
 */
export function petrinexFields({ months, to }, units, aer = { matched: [], unmatched: [] }, { nearKm = 15, maxKm = 10 } = {}) {
  const [ty, tm] = to.split('-').map(Number);
  const end = MI({ y: ty, m: tm });
  const start = end - 11;
  // each battery once, with its months
  const bats = new Map();
  for (const mo of months) {
    for (const b of mo.batteries) {
      let x = bats.get(b.id);
      if (!x) bats.set(b.id, (x = { ...b, prov: mo.prov, byMonth: new Map() }));
      x.byMonth.set(MI(mo), { y: mo.y, m: mo.m, oil: b.oil, cond: b.cond, gas: b.gas, water: b.water });
      if (MI(mo) >= MI(x.latest ?? { y: 0, m: 1 })) Object.assign(x, { name: b.name, operator: b.operator, latest: { y: mo.y, m: mo.m } });
    }
  }

  // GEM outlines: smallest first, so a battery inside nested outlines goes to the innermost one
  const outlines = units.filter((u) => u.geometry && /polygon|^point$/i.test(u.geometry.type)).map((u) => ({ u, km2: areaKm2(u.geometry) ?? Infinity, bbox: bboxOf(u.geometry), verts: vertices(u.geometry) })).sort((a, b) => a.km2 - b.km2);
  const inUnit = (pt) => {
    const hit = outlines.find((o) => o.u.geometry.type !== 'Point' && pt[0] >= o.bbox[0] && pt[0] <= o.bbox[2] && pt[1] >= o.bbox[1] && pt[1] <= o.bbox[3] && pointInGeometry(pt, o.u.geometry));
    if (hit) return hit.u;
    const dLon = maxKm / (111.32 * Math.cos((pt[1] * Math.PI) / 180)), dLat = maxKm / 111.2;
    let best = null, bestD = maxKm;
    for (const o of outlines) {
      if (pt[0] < o.bbox[0] - dLon || pt[0] > o.bbox[2] + dLon || pt[1] < o.bbox[1] - dLat || pt[1] > o.bbox[3] + dLat) continue;
      for (const v of o.verts) {
        const d = distKm(v, pt);
        if (d < bestD) { bestD = d; best = o.u; }
      }
    }
    return best;
  };

  const per = new Map(units.map((u) => [u, []]));
  const sands = [];
  const outside = { oil: 0, gas: 0, batteries: 0 };
  for (const b of bats.values()) {
    if (!b.point) continue;
    if (b.prov === 'AB' && OIL_SANDS.test(b.kind)) {
      sands.push(b);
      continue;
    }
    const u = inUnit(b.point);
    if (u) per.get(u).push(b);
    else {
      outside.batteries++;
      for (const [k, e] of b.byMonth) if (k >= start) { outside.oil += (e.oil + e.cond) / 1e6; outside.gas += e.gas / 1e6; }
    }
  }

  const sum = (list) => {
    const byM = new Map();
    const ops = new Map();
    for (const b of list) {
      for (const [k, e] of b.byMonth) {
        const t = byM.get(k) ?? { y: e.y, m: e.m, oil: 0, gas: 0, ngl: null, cond: 0, oe: 0, water: 0 };
        t.oil += e.oil / 1e6; t.cond += e.cond / 1e6; t.gas += e.gas / 1e6; t.water += e.water / 1e6;
        byM.set(k, t);
        if (k >= start) ops.set(b.operator, (ops.get(b.operator) ?? 0) + (e.oil + e.cond) / 1e6 + e.gas / 1e6);
      }
    }
    // oil includes condensate, as for the other regulators; condensate is also listed apart
    const monthly = [...byM.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => ({ y: t.y, m: t.m, oil: r6(t.oil + t.cond), gas: r6(t.gas), ngl: null, cond: r6(t.cond), oe: r6(t.oil + t.cond + t.gas), water: r6(t.water) }));
    const year = monthly.filter((e) => MI(e) >= start);
    const oil12 = r6(year.reduce((t, e) => t + e.oil, 0)), gas12 = r6(year.reduce((t, e) => t + e.gas, 0)), cond12 = r6(year.reduce((t, e) => t + e.cond, 0));
    const total = [...ops.values()].reduce((t, v) => t + v, 0);
    const operators = [...ops.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([company, v]) => ({ company, share: r6(v / total) }));
    return { monthly, oil12, gas12, cond12, last12: r6(oil12 + gas12), months: 12, to, batteries: list.length, operators };
  };

  const reported = new Map();
  for (const [u, list] of per) reported.set(u, sum(list));

  // oil sands schemes GEM has no unit for
  const matchedOps = new Set(aer.matched.map((s) => operatorKey(s.operator)));
  const unmatchedOf = new Map();
  for (const s of aer.unmatched) {
    const k = operatorKey(s.operator);
    if (!unmatchedOf.has(k)) unmatchedOf.set(k, []);
    unmatchedOf.get(k).push(s);
  }
  // 1. operators the AER reports on no GEM unit at all: their batteries are their schemes – grouped per neighbourhood
  const groups = [];
  const theirs = new Map(); // operator → its oil sands batteries (for the others' positions below)
  for (const b of sands.sort((x, y) => total(y) - total(x))) {
    const op = operatorKey(b.operator);
    if (!theirs.has(op)) theirs.set(op, []);
    theirs.get(op).push(b);
    if (matchedOps.has(op)) continue;
    const g = groups.find((g) => g.op === op && distKm(g.point, b.point) <= nearKm);
    if (g) g.list.push(b);
    else groups.push({ op, operator: b.operator, point: b.point, name: schemeName(b.name), list: [b] });
  }
  for (const g of groups) {
    // an operator's single group takes the name of its single named scheme
    const named = (unmatchedOf.get(g.op) ?? []).filter((s) => s.name);
    if (named.length === 1 && groups.filter((x) => x.op === g.op).length === 1) g.name = named[0].name;
  }
  /** @type {any[]} */
  const schemes = groups
    .map((g) => ({ name: g.name, operator: g.operator, point: g.point, source: 'petrinex', approvals: (unmatchedOf.get(g.op) ?? []).map((s) => s.approval), ...sum(g.list) }))
    .filter((s) => s.monthly.some((e) => e.oe > 0));

  // 2. the other schemes of operators the AER reports on GEM units: the AER's volumes (their batteries may serve
  //    several schemes – Narrows Lake is processed at Christina Lake), placed at the operator's batteries in the
  //    scheme's oil sands area – one unit per operator and area
  const byArea = new Map();
  for (const s of aer.unmatched) {
    const op = operatorKey(s.operator);
    if (!matchedOps.has(op)) continue;
    const area = areaOf(s.area);
    const k = `${op}|${area}`;
    if (!byArea.has(k)) byArea.set(k, { op, area, operator: s.operator, list: [] });
    byArea.get(k).list.push(s);
  }
  for (const g of byArea.values()) {
    const bats = theirs.get(g.op) ?? [];
    const here = bats.filter((b) => nearestArea(b.point) === g.area);
    const pick = here.length ? here : bats;
    if (!pick.length) continue;
    const w = pick.map((b) => total(b) || 1), W = w.reduce((t, v) => t + v, 0);
    const point = [0, 1].map((i) => Math.round((pick.reduce((t, b, j) => t + b.point[i] * w[j], 0) / W) * 1e5) / 1e5);
    const named = g.list.filter((s) => s.name);
    // a scheme with most of the volume names the unit
    const all = g.list.reduce((t, s) => t + (s.kbd || 0), 0);
    const main = named.find((s) => (s.kbd || 0) >= 0.75 * all);
    const name = main ? main.name : `${cleanOperator(g.operator)} – ${g.area} schemes`;
    const monthly = st53Monthly(g.list);
    if (!monthly.some((e) => e.oe > 0)) continue;
    const end12 = MI(monthly.at(-1)) - 11;
    const oil12 = r6(monthly.filter((e) => MI(e) >= end12).reduce((t, e) => t + e.oil, 0));
    schemes.push({ name, operator: g.operator, point, source: 'aer', approvals: g.list.map((s) => s.approval), schemeNames: named.map((s) => s.name), area: g.area, monthly, oil12, gas12: 0, cond12: 0, last12: oil12, months: 12, to: ym(monthly.at(-1)), batteries: pick.length, operators: [{ company: cleanOperator(g.operator), share: 1 }] });
  }
  return { reported, schemes, outside: { oil: r6(outside.oil), gas: r6(outside.gas), batteries: outside.batteries }, to };
}

/** The oil sands areas, by a point inside each (for placing the AER's schemes near their operator's batteries). */
const AREAS = { Athabasca: [-112, 56.5], 'Cold Lake': [-110.6, 54.4], 'Peace River': [-116.8, 56.1] };
const areaOf = (s) => Object.keys(AREAS).find((a) => String(s ?? '').toLowerCase().startsWith(a.toLowerCase())) ?? 'Athabasca';
const nearestArea = (pt) => Object.entries(AREAS).reduce((best, [a, c]) => (distKm(c, pt) < distKm(AREAS[best], pt) ? a : best), 'Athabasca');
const cleanOperator = (s) => String(s ?? '').replace(/\s*\([^)]*\)/g, '').replace(/,?\s+(inc|ltd|limited|corp|corporation|ulc)\.?$/i, '').trim();
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** ST53 schemes' daily rates (m³/d per month) → a summed monthly series in MSm³. */
function st53Monthly(list) {
  const by = new Map();
  for (const s of list) for (const x of s.monthly ?? []) {
    const k = MI(x);
    const t = by.get(k) ?? { y: x.y, m: x.m, oil: 0, gas: 0, ngl: null, cond: null, oe: 0, water: null };
    t.oil += (x.m3d * daysIn(x.y, x.m)) / 1e6;
    by.set(k, t);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => ({ ...t, oil: r6(t.oil), oe: r6(t.oil) }));
}

function total(b) {
  let t = 0;
  for (const e of b.byMonth.values()) t += e.oil + e.cond;
  return t;
}
function vertices(g) {
  if (g.type === 'Point') return [g.coordinates];
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.flatMap((p) => p[0]);
}
function bboxOf(g) {
  if (g.type === 'Point') return [g.coordinates[0], g.coordinates[1], g.coordinates[0], g.coordinates[1]];
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of polys) for (const [x, y] of p[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
}

/** "CVE CHRISTINA LAKE LEISMER 08-17" / "Kirby North 01-06-075-08W4" → "Christina Lake Leismer" / "Kirby North". */
export function schemeName(name) {
  const s = String(name ?? '')
    .replace(/\b\d{1,3}(-\d{1,3}){1,3}\s*w\d\w*\b/gi, ' ')
    .replace(/\b\d{1,2}-\d{1,3}(-\d{1,3})*\b/g, ' ')
    .replace(/\b(cve|pc|aoc|groc|ipc|cnrl|bty|battery|mwb|sagd|cpf|facility|treating|prod|producers|pad|oil|bitumen|in[- ]situ|oil sands|phase|#\d+|w\dm?)\b/gi, ' ')
    .replace(/[^a-z0-9 /&'-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) || String(name ?? '').trim();
}
