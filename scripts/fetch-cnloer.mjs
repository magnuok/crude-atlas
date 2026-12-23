#!/usr/bin/env node
/**
 * Canada – Newfoundland & Labrador offshore, from the Canada-Newfoundland and Labrador Offshore Energy
 * Regulator (C-NLOER, formerly C-NLOPB). Writes public/data/nfl/.
 *
 * Sources
 *   - Statistics page (www.cnloer.ca/information/statistics/): one PDF per field and year since 2002 –
 *     "<Field> Field Monthly Production - <year>" (oil m³, gas 10³ m³, water m³ per reservoir and
 *     month) and "Monthly Production Totals" (used to check the parse and to fill a missing file).
 *     Parsed with scripts/cnloer-pdf.mjs (poppler's pdftotext).
 *   - ArcGIS Hub (home-cnlopb.hub.arcgis.com) shapefiles, downloaded from ArcGIS Online by item id:
 *     production licences (field outlines via "ComDisArea", interest holders with shares),
 *     significant discovery licences, exploration licences, production installations, and
 *     development / exploration / delineation / dual-classified wells. NAD83 (≈ WGS84).
 *   - No offshore oil pipelines: crude is shipped by shuttle tanker.
 *
 * Usage: node scripts/fetch-cnloer.mjs   (normally via scripts/build.mjs nfl)
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  areaKm2, buildCompanies, compactProduction, dataDir, fc, feature, fieldPoints, labelPoint, last12Of, makeLog, monthIndex, pointInGeometry, round, runIfMain, slug,
  writer, yearlyTotals,
} from './lib.mjs';
import { zipEntries } from './xlsx.mjs';
import { readShapefile, utmToWgs84 } from './shapefile.mjs';
import { dissolve } from './fetch-boem.mjs';
import { parseProduction, pdfText } from './cnloer-pdf.mjs';

const log = makeLog('cnloer');
const SITE = 'https://www.cnloer.ca';
const STATS = `${SITE}/information/statistics/`;
const ITEM = (id) => `https://www.arcgis.com/sharing/rest/content/items/${id}/data`;
/** ArcGIS Online item ids of the Hub shapefiles (stable across updates of the same item) */
const SHAPES = {
  productionLicences: '5d563b7108fc41d2add34170ea36edd4',
  discoveryLicences: 'b7206e539db54daf8548c2c0e2777eb6',
  explorationLicences: 'b1f536a6a7554608aec2810c95821ccc',
  installations: '5af28186d92f4d03857102afe733ad3b',
  developmentWells: '28cac5ccdace47819a69e897c79ae729',
  explorationWells: 'd4174b3353b3436fa7b7d182aaf656f5',
  delineationWells: '6ff2b3c3d4924497bde5d25e7df6fcc9',
  dualWells: '04d2b5254f894984a59fe322abe98d65',
};
/** production PDF file code → field (as named in the licences' "ComDisArea") */
const PDF_FIELDS = { h: 'Hibernia', he: 'Hebron', t: 'Terra Nova', w: 'White Rose', n: 'North Amethyst' };
const CACHE = path.resolve('.cache/cnloer');
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const REGION = { id: 'nfl', name: 'Newfoundland & Labrador offshore' };
const THIS_YEAR = new Date().getUTCFullYear();

// ---- downloads ------------------------------------------------------------------------------

async function download(url, name, { maxAgeDays = 0 } = {}) {
  await mkdir(CACHE, { recursive: true });
  const p = path.join(CACHE, name);
  if (existsSync(p) && (maxAgeDays === Infinity || Date.now() - (await stat(p)).mtimeMs < maxAgeDays * 86400e3)) return p;
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await writeFile(p, Buffer.from(await r.arrayBuffer()));
      return p;
    } catch (e) {
      if (i >= 3) throw new Error(`${url}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
/** A zipped Hub shapefile → features */
async function hubShapefile(key, opts) {
  const zip = await download(ITEM(SHAPES[key]), `${key}.zip`, { maxAgeDays: 7 });
  const dir = path.join(CACHE, key);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const [entry, read] of zipEntries(await readFile(zip))) if (!entry.endsWith('/')) await writeFile(path.join(dir, path.basename(entry)), read());
  const shp = (await readdir(dir)).find((f) => /\.shp$/i.test(f));
  if (!shp) throw new Error(`no .shp in ${key}`);
  return readShapefile(path.join(dir, shp), opts);
}

// ---- helpers --------------------------------------------------------------------------------

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** "March 14, 2025" → "2025-03-14" */
const usDate = (s) => {
  const m = String(s ?? '').match(/([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (!m) return null;
  const mi = MONTH_NAMES.findIndex((n) => n.startsWith(m[1].toLowerCase().slice(0, 3)));
  return mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
};
const metres = (s) => { const n = parseFloat(String(s ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? Math.round(n) : null; };
const fieldName = (s) => String(s ?? '').replace(/\s+Asset$/i, '').trim();
/** @type {[RegExp, string][]} */
const COMPANY_ALIASES = [
  [/EXXON|MOBIL|IMPERIAL OIL/i, 'ExxonMobil'], [/CHEVRON|CHEVON/i, 'Chevron'], [/SUNCOR|PETRO-CANADA/i, 'Suncor'], [/CENOVUS|HUSKY/i, 'Cenovus'],
  [/EQUINOR|STATOIL/i, 'Equinor'], [/MURPHY/i, 'Murphy Oil'], [/NALCOR|OILCO|NEWFOUNDLAND AND LABRADOR OIL/i, 'Nalcor Energy'],
  [/CANADA HIBERNIA HOLDING/i, 'Canada Hibernia Holding'], [/HIBERNIA MANAGEMENT/i, 'HMDC'], [/BP\b/i, 'BP'], [/SHELL/i, 'Shell'],
  [/MOBIL GULF|GULF CANADA/i, 'Gulf Canada'], [/BHP/i, 'BHP'],
];
const company = (s) => {
  const t = String(s ?? '').replace(/\s+et al\.?$/i, '').trim();
  for (const [re, n] of COMPANY_ALIASES) if (re.test(t)) return n;
  return t.replace(/,?\s+(Canada\s+)?(Ltd\.?|Limited|Inc\.?|Corporation|Corp\.?|Properties|Resources)$/i, '').trim() || null;
};
/** "ExxonMobil Canada Ltd. (35.4552113%)" → { company, share } */
const holder = (s) => {
  const m = String(s ?? '').match(/^(.*?)\s*\(([\d.]+)\s*%\)\s*$/);
  return m ? { company: company(m[1]), share: Number(m[2]) } : null;
};
/** interest holders of a licence; entities of the same group (e.g. two ExxonMobil companies) are summed */
const holders = (p) => {
  const m = new Map();
  for (const h of Object.keys(p).filter((k) => /^IntHold\d+$/.test(k)).map((k) => holder(p[k])).filter(Boolean)) m.set(h.company, round((m.get(h.company) ?? 0) + h.share, 4));
  return [...m].map(([company, share]) => ({ company, share })).sort((a, b) => b.share - a.share);
};
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const merge = (polys) => {
  const merged = polys.length > 1 ? dissolve(polys) ?? polys : polys;
  return merged.length === 1 ? { type: 'Polygon', coordinates: merged[0] } : { type: 'MultiPolygon', coordinates: merged };
};

// ---- build ----------------------------------------------------------------------------------

export async function build() {
  const OUT = dataDir(REGION.id);
  const write = writer(OUT);
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  // ---- production PDFs ------------------------------------------------------------------------
  const page = await readFile(await download(STATS, 'statistics.html'), 'utf8');
  const pdfs = [...new Set([...page.matchAll(/href="([^"]*\/(\d{4})([a-z]{1,2})pro\.pdf)"/g)].map((m) => `${m[2]}|${m[3]}`))]
    .map((k) => { const [y, code] = k.split('|'); return { year: Number(y), code }; })
    .filter((x) => x.code === 'm' || PDF_FIELDS[x.code]);
  if (pdfs.length < 50) throw new Error(`only ${pdfs.length} production PDFs linked on ${STATS} – page changed?`);
  const prod = new Map(); // field → Map<monthIndex, {y, m, oil, gas, water}>
  const totals = new Map(); // monthIndex → {oil, gas, water}
  const have = new Set(); // "field|year" parsed
  for (const { year, code } of pdfs.sort((a, b) => a.year - b.year)) {
    const name = `${year}${code}pro.pdf`;
    let file;
    try {
      // past years rarely change: keep them; the current and previous year are re-downloaded
      file = await download(`${SITE}/wp-content/uploads/${name}`, name, { maxAgeDays: year >= THIS_YEAR - 1 ? 0 : Infinity });
      if (!(await readFile(file)).subarray(0, 5).toString().startsWith('%PDF')) throw new Error('not a PDF');
    } catch (e) {
      log(`skipped ${name}: ${e.message}`);
      continue;
    }
    const t = parseProduction(await pdfText(file));
    for (const [m, v] of t.months) {
      const idx = monthIndex(year, m);
      if (code === 'm') { totals.set(idx, v); continue; }
      const f = PDF_FIELDS[code];
      if (!prod.has(f)) prod.set(f, new Map());
      prod.get(f).set(idx, { y: year, m, ...v });
      have.add(`${f}|${year}`);
    }
  }
  // a field file missing for a year (a dead link): the regulator's monthly total minus the other fields
  for (const [idx, tot] of totals) {
    const y = Math.floor(idx / 12), m = (idx % 12) + 1; // monthIndex is y*12 + (m-1)
    // fields producing within two years of this month but without a table for its year
    const missing = Object.values(PDF_FIELDS).filter((f) => !have.has(`${f}|${y}`) && [...(prod.get(f)?.keys() ?? [])].some((i) => Math.abs(i - idx) <= 24));
    if (missing.length !== 1) continue;
    const others = [...prod.entries()].filter(([f]) => f !== missing[0]).map(([, p]) => p.get(idx) ?? { oil: 0, gas: 0, water: 0 });
    const rest = (k) => Math.max(0, tot[k] - others.reduce((s, o) => s + o[k], 0));
    if (rest('oil') < tot.oil * 0.005) continue; // rounding noise before the field started
    prod.get(missing[0]).set(idx, { y, m, oil: rest('oil'), gas: rest('gas'), water: rest('water'), filled: true });
  }
  let checked = 0, off = 0;
  for (const [idx, tot] of totals) {
    const sum = [...prod.values()].reduce((s, p) => s + (p.get(idx)?.oil ?? 0), 0);
    checked++;
    if (Math.abs(sum - tot.oil) > Math.max(100, tot.oil * 0.005)) off++;
  }
  if (off > checked * 0.05) throw new Error(`field production differs from the monthly totals in ${off} of ${checked} months – PDF layout changed?`);
  const cutIdx = Math.max(...totals.keys());
  log(`production: ${[...prod].map(([f, p]) => `${f} ${p.size}`).join(', ')} months; ${checked - off}/${checked} months match the regulator's totals; last ${Math.floor(cutIdx / 12)}-${(cutIdx % 12) + 1}`);

  // ---- shapefiles -----------------------------------------------------------------------------
  const [pls, sdls, els, inst, ...wellSets] = await Promise.all([
    hubShapefile('productionLicences'), hubShapefile('discoveryLicences'), hubShapefile('explorationLicences'),
    hubShapefile('installations', { project: utmToWgs84({ zone: 22, datum: 'WGS84' }) }),
    hubShapefile('developmentWells'), hubShapefile('explorationWells'), hubShapefile('delineationWells'), hubShapefile('dualWells'),
  ]);
  log(`shapes: ${pls.length} production licences, ${sdls.length} SDLs, ${els.length} ELs, ${inst.length} installations, ${wellSets.map((w) => w.length).join('/')} wells`);

  // ---- fields: production licences grouped by their field ("ComDisArea") ------------------------
  const plField = new Map(); // "PL 1001" → field name
  const groups = new Map();
  for (const l of pls) {
    if (!l.geometry) continue;
    const name = fieldName(l.properties.ComDisArea) || l.properties.Licence;
    plField.set(l.properties.Licence, name);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(l);
  }
  // first oil per field from the installations (the production tables start in 2002; Hibernia began in 1997)
  const firstOil = new Map();
  for (const { properties: p } of inst) {
    const y = Number(usDate(p.FirstOil)?.slice(0, 4));
    for (const k of ['Licence1']) { // the host field – tie-backs (e.g. North Amethyst to SeaRose) started later
      const f = plField.get(p[k]);
      if (f && y && !(firstOil.get(f) <= y)) firstOil.set(f, y);
    }
  }
  const fieldFeatures = [], fieldInfo = [], prodById = new Map();
  for (const [name, lics] of groups) {
    const geometry = merge(lics.flatMap((l) => polysOf(l.geometry)));
    // ownership: the field's largest licence (the original unit; extensions can differ slightly)
    const main = [...lics].sort((a, b) => areaKm2(b.geometry) - areaKm2(a.geometry))[0].properties;
    const licensees = holders(main);
    const operator = company(main.LicenceRep);
    const monthly = [...(prod.get(name) ?? new Map())].sort((a, b) => a[0] - b[0]).map(([, v]) => ({
      // produced gas is almost all re-injected (no gas export from the NL offshore): oil only counts as o.e.
      y: v.y, m: v.m, oil: v.oil / 1e6, gas: v.gas / 1e6, ngl: 0, cond: 0, oe: v.oil / 1e6, water: v.water / 1e6,
    }));
    const l12 = last12Of(monthly, cutIdx);
    const first = monthly.find((p) => p.oe > 0);
    const id = slug(name);
    const props = {
      id: `nfl-field-${id}`,
      npdid: id,
      kind: 'field',
      country: 'CA',
      name,
      status: l12.oe > 0 ? 'Producing' : monthly.length ? 'Shut down' : 'Approved for production',
      hc: 'OIL',
      area: 'Jeanne d\'Arc Basin',
      operator,
      startYear: Math.min(firstOil.get(name) ?? Infinity, first?.y ?? Infinity) === Infinity ? null : Math.min(firstOil.get(name) ?? Infinity, first?.y ?? Infinity),
      licences: lics.map((l) => l.properties.Licence).sort().join(', '),
      oe12: round(l12.oe, 4),
      oil12: round(l12.oil, 4),
      gas12: round(l12.gas, 4),
      remainingOe: null,
      recoverableOe: null,
      url: STATS,
      areaKm2: areaKm2(geometry),
    };
    fieldFeatures.push(feature(geometry, props));
    prodById.set(id, monthly);
    fieldInfo.push({ ...props, licensees: licensees.length ? licensees : operator ? [{ company: operator, share: 100 }] : [], monthly });
    await write(`fields/${id}.json`, {
      npdid: id,
      name,
      note: `Monthly production from the C-NLOER field tables (since 2002; earlier years are not published as tables). Gas is produced gas – almost all of it is re-injected, so it is not counted in oil equivalents. Licensees and shares of ${main.Licence}.`,
      description: [],
      images: [],
      reserves: null,
      licensees: (licensees.length ? licensees : []).map((l) => ({ ...l, sdfi: null })),
      operators: operator ? [{ company: operator, from: null, to: null }] : [],
      statusHistory: [],
      investmentExpected: null,
      production: compactProduction(monthly),
    });
  }
  const unplaced = [...prod.keys()].filter((f) => !groups.has(f));
  if (unplaced.length) log(`production without a licence outline (left out): ${unplaced.join(', ')}`);
  log(`fields: ${fieldFeatures.length} (${fieldFeatures.filter((f) => f.properties.status === 'Producing').length} producing)`);
  await write('fields.geojson', fc(fieldFeatures));
  await write('fieldpoints.geojson', fieldPoints(fieldFeatures));
  const fieldOf = (licence) => fieldFeatures.find((f) => f.properties.name === plField.get(licence)) ?? null;

  // ---- discoveries: significant discovery licences grouped by discovery well ---------------------
  const discGroups = new Map();
  for (const l of sdls) {
    if (!l.geometry) continue;
    const well = String(l.properties.RelDisWell ?? '').trim() || l.properties.Licence;
    if (!discGroups.has(well)) discGroups.set(well, []);
    discGroups.get(well).push(l);
  }
  const discFeatures = [...discGroups].map(([well, lics]) => {
    const name = well.replace(/\s+[A-Z]{1,2}-\d+[A-Z]?$/, '').replace(/^Whiterose$/i, 'White Rose').replace(/\bDu Nord\b/, 'du Nord');
    const geometry = merge(lics.flatMap((l) => polysOf(l.geometry)));
    const host = fieldFeatures.find((f) => pointInGeometry(labelPoint(geometry), f.geometry));
    return feature(geometry, {
      id: `nfl-discovery-${slug(well)}`,
      kind: 'discovery',
      country: 'CA',
      name,
      status: host ? 'Included in field' : 'Significant discovery',
      hc: null,
      area: null,
      operator: company(lics[0].properties.LicenceRep),
      discoveryYear: null,
      discoveryWell: well,
      field: host?.properties.name ?? null,
      licences: lics.map((l) => l.properties.Licence).join(', '),
      recoverableOe: null,
      url: null,
    });
  });
  log(`discoveries: ${discFeatures.length} (from ${sdls.length} significant discovery licences)`);
  await write('discoveries.geojson', fc(discFeatures));

  // ---- installations ---------------------------------------------------------------------------
  const seenInst = new Set();
  const fclFeatures = inst.filter((i) => i.geometry && !seenInst.has(i.properties.Prod_Instl) && seenInst.add(i.properties.Prod_Instl)).map(({ geometry, properties: p }) => {
    const name = String(p.Prod_Instl).trim();
    const host = fieldOf(p.Licence1);
    const ship = /FPSO|FPU/i.test(name);
    return feature({ type: 'Point', coordinates: geometry.coordinates.map((v) => round(v, 6)) }, {
      id: `nfl-facility-${slug(name)}`,
      kind: 'facility',
      country: 'CA',
      name,
      type: ship ? 'FPSO' : 'Gravity-based structure',
      category: ship ? 'ship' : 'fixed',
      phase: 'IN SERVICE',
      active: true,
      surface: true,
      processing: true,
      functions: 'Drilling, production, storage',
      belongsTo: host?.properties.name ?? null,
      belongsToKind: host ? 'FIELD' : null,
      belongsToNpdid: host?.properties.npdid ?? null,
      operator: company(p.Operator),
      startup: usDate(p.FirstOil),
      waterDepth: null,
      nation: 'Canada',
      url: null,
    });
  });
  log(`installations: ${fclFeatures.length}`);
  await write('facilities.geojson', fc(fclFeatures));
  await write('pipelines.geojson', fc([]));

  // ---- wells -----------------------------------------------------------------------------------
  const seenWell = new Set();
  const wlbFeatures = [];
  for (const w of wellSets.flat()) {
    const p = w.properties;
    // recent wells can have an empty shape: fall back to the decimal surface position in the attributes
    const valid = (c) => Array.isArray(c) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90 && c[0] !== 0; // the shapefile 'no data' value is -1.8e308
    const xy = valid(w.geometry?.coordinates) ? w.geometry.coordinates : [Number(p.DecimalLon), Number(p.DecimalLat)];
    if (!valid(xy) || !p.Wellname) continue;
    let id = `nfl-wellbore-${slug(p.WellNumber || p.Wellname)}`;
    if (seenWell.has(id)) continue;
    seenWell.add(id);
    // a well can be re-entered up to five times: the last termination date completes it
    const reTerm = [1, 2, 3, 4, 5].map((i) => usDate(p[`RE${i}TermDte`])).filter(Boolean);
    const host = fieldOf(p.Licence1);
    wlbFeatures.push(feature({ type: 'Point', coordinates: xy.map((v) => round(v, 6)) }, {
      id,
      kind: 'wellbore',
      country: 'CA',
      name: String(p.Wellname).trim(),
      alias: p.WellNumber || null,
      purpose: String(p.Classifi ?? '').toUpperCase() || null,
      wellType: null,
      status: p.WellStatus || null,
      content: /oil/i.test(p.WellStatus ?? '') ? 'OIL' : /gas/i.test(p.WellStatus ?? '') ? 'GAS' : /dry/i.test(p.WellStatus ?? '') ? 'DRY' : null,
      entry: usDate(p.SpudDate),
      completion: reTerm.at(-1) ?? usDate(p.TermDate),
      field: host?.properties.name ?? null,
      operator: company(p.Operator),
      licence: p.Licence1 || null,
      totalDepth: metres(p.TotDpthMD),
      waterDepth: metres(p.WaterDepth),
      rig: p.DrillUnit1 || null,
      url: null,
    }));
  }
  log(`wells: ${wlbFeatures.length} (${wlbFeatures.filter((f) => f.properties.field).length} in a production licence)`);
  await write('wellbores.geojson', fc(wlbFeatures));

  // ---- licences --------------------------------------------------------------------------------
  const licenceFeatures = [...pls.map((l) => ({ type: 'Production licence', l })), ...els.map((l) => ({ type: 'Exploration licence', l }))]
    .filter(({ l }) => l.geometry)
    .map(({ type, l }) => feature(l.geometry, {
      id: `nfl-licence-${slug(l.properties.Licence)}`,
      kind: 'licence',
      country: 'CA',
      name: l.properties.Licence,
      licenceType: type,
      operator: company(l.properties.LicenceRep),
      licensees: holders(l.properties).map((h) => `${h.company} ${h.share}%`).join(', ') || null,
      fields: plField.get(l.properties.Licence) ?? null,
      granted: usDate(l.properties.Effective),
    }));
  await write('licences.geojson', fc(licenceFeatures));
  await write('quadrants.geojson', fc([]));

  // ---- companies & summary -----------------------------------------------------------------------
  const cutoff = `${Math.floor(cutIdx / 12)}-${String((cutIdx % 12) + 1).padStart(2, '0')}`;
  await write('companies.json', buildCompanies(fieldInfo, {
    cutoff,
    note: 'Equity production = monthly field production (C-NLOER) × interest share in the field\'s main production licence.',
  }));
  const t = { oil: 0, gas: 0, ngl: 0, cond: 0, oe: 0 };
  for (const p of fieldFeatures.map((f) => f.properties)) { t.oil += p.oil12; t.oe += p.oe12; }
  for (const k in t) t[k] = round(t[k], 2);
  await write('summary.json', {
    country: 'CA',
    name: 'Canada – Newfoundland & Labrador offshore',
    source: 'Canada-Newfoundland and Labrador Offshore Energy Regulator (C-NLOER) – production tables, licences, installations, wells',
    licence: 'Public information (C-NLOER), no licence stated',
    fetchedAt: new Date().toISOString(),
    productionCutoff: cutoff,
    note: 'Monthly production per field from the regulator\'s PDF tables since 2002. Gas is produced gas, almost all of it re-injected (there is no gas export from the Newfoundland offshore), so o.e. counts oil only.',
    counts: {
      fields: fieldFeatures.length,
      producingFields: fieldFeatures.filter((f) => f.properties.status === 'Producing').length,
      facilities: fclFeatures.length,
      activeFacilities: fclFeatures.length,
      pipelines: 0,
      discoveries: discFeatures.length,
      wellbores: wlbFeatures.length,
    },
    last12: t,
    yearly: yearlyTotals(prodById),
    topFields: fieldFeatures.map((f) => f.properties).filter((p) => p.oe12 > 0).sort((a, b) => b.oe12 - a.oe12)
      .map((p) => ({ id: p.id, name: p.name, oe12: p.oe12, hc: p.hc })),
    perCountry: { CA: t.oe },
  });
  log(`done → nfl (last 12 months ${t.oe} MSm³ o.e.)`);
}

runIfMain(import.meta.url, build);
