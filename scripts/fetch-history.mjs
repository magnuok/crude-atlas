#!/usr/bin/env node
/**
 * Builds the historical production snapshot behind the "History" timeline:
 * annual oil and gas production per country from the start of the oil industry to today.
 *
 * Sources
 *   - Our World in Data "fossil-fuels" Grapher CSV (CC BY 4.0): per-country oil and gas production
 *     1900–today in TWh. OWID merges Etemad & Luciani, *World Energy Production 1800–1985* (machine-
 *     readable 1900–1979 via The Shift Project), the Energy Institute Statistical Review and the U.S. EIA.
 *     Historical entities (USSR, Czechoslovakia, Yugoslavia, …) are included for the years when no
 *     successor state reports.
 *   - U.S. EIA International Energy Statistics (INTL.zip, public domain): annual production in energy terms per
 *     country from 1980 – the same series as the Countries panel (fetch-countries.mjs). From each country's first
 *     EIA year on the timeline shows the EIA's values; OWID's older years are scaled to meet them
 *     (historyCore.mjs), so the series does not jump. The figures end with the EIA's latest year
 *     (the timeline runs on to its latest event, src/lib/timelineCore.ts).
 *   - U.S. EIA "U.S. Field Production of Crude Oil" (public domain): annual 1859–today, used for the
 *     years before 1900 and scaled so the series joins OWID's value in 1900.
 *   - Approximate pre-1900 Russian Empire (Baku) output from standard histories, flagged as approximate.
 *   - Label points from public/data/countries.geojson (Natural Earth, built by fetch-trade.mjs).
 *
 * Output: public/data/history.json (TWh/year, arrays aligned to a `from` year per series).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dataDir, fetchRetry, makeLog, parseCsv, round, runIfMain } from './lib.mjs';
import { bulkFile } from './fetch-countries.mjs';
import { energyProduction } from './eiaCore.mjs';
import { joinAtEia } from './historyCore.mjs';

const OUT = dataDir('history.json');
const CACHE = path.resolve('.cache/owid');
/** Country label points come from the trade snapshot – the one being built in this run, else the published one. */
const COUNTRIES_GEOJSON = [dataDir('countries.geojson'), path.resolve('public/data/countries.geojson')].find((p) => existsSync(p)) ?? dataDir('countries.geojson');
const OWID_URL = (fuel) => `https://ourworldindata.org/grapher/fossil-fuels.csv?fuel=${fuel}&metric=production&per_capita=total`;
const EIA_URL = 'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=MCRFPUS1&f=A';
const log = makeLog('history');
/** EIA production series (energy terms) by ISO3 code – the history uses them from 1980. */
async function fetchEiaEnergy() {
  const series = [];
  for (const line of (await bulkFile()).split('\n')) if (/"series_id":\s*"INTL\.(4415|4413)-1-[A-Z]{3,4}-QBTU\.A"/.test(line)) series.push(JSON.parse(line));
  const m = energyProduction(series);
  if (!m.get('WORL')?.oil.size || !m.get('WORL')?.gas.size) throw new Error(`EIA INTL: no world energy production series (${series.length} series) – format changed?`);
  return m;
}

/** OWID entity → successor ISO3 codes. The entity is kept only in years when none of them has data. */
const SUCCESSORS = {
  USSR: ['RUS', 'UKR', 'KAZ', 'AZE', 'TKM', 'UZB', 'BLR', 'GEO', 'KGZ', 'TJK', 'LTU', 'LVA', 'EST', 'MDA', 'ARM'],
  Czechoslovakia: ['CZE', 'SVK'],
  Yugoslavia: ['SRB', 'HRV', 'SVN', 'BIH', 'MKD', 'MNE', 'Serbia and Montenegro'],
  'Serbia and Montenegro': ['SRB', 'MNE'],
  'East Germany': ['DEU'],
  'West Germany': ['DEU'],
};
/** Display names and bubble positions for entities without an ISO3 outline. */
const HISTORICAL = {
  USSR: { name: 'Russia / USSR', lon: 60, lat: 56 },
  Czechoslovakia: { name: 'Czechoslovakia', lon: 17.5, lat: 49.3 },
  Yugoslavia: { name: 'Yugoslavia', lon: 19, lat: 44.5 },
  'Serbia and Montenegro': { name: 'Serbia and Montenegro', lon: 20.5, lat: 43.9 },
  'East Germany': { name: 'East Germany', lon: 12.7, lat: 52.2 },
  'West Germany': { name: 'West Germany', lon: 9, lat: 50.5 },
};
/** Small states missing from the 1:110m outlines. */
const FALLBACK_POINTS = { BHR: [50.55, 26.05], BRB: [-59.55, 13.18], BRN: [114.7, 4.5], TTO: [-61.2, 10.5], SGP: [103.82, 1.35], MLT: [14.4, 35.9], HKG: [114.17, 22.3] };
/**
 * Russian Empire crude output before 1900 in million tonnes (≈ Mtoe), from the usual histories of the
 * Baku industry (Yergin, *The Prize*; Mir-Babayev). Interpolated between points and flagged approximate.
 */
const RUSSIA_PRE_1900_MT = [[1863, 0.005], [1870, 0.03], [1875, 0.08], [1880, 0.4], [1885, 1.9], [1890, 3.9], [1895, 6.1], [1898, 8.3], [1899, 9.1]];
const TWH_PER_MTOE = 11.63;
const START_YEAR = 1859;

async function cached(name, url, headers = {}) {
  mkdirSync(CACHE, { recursive: true });
  const p = path.join(CACHE, name);
  if (existsSync(p)) return readFileSync(p, 'utf8');
  log('downloading', name);
  const r = await fetchRetry(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas fetch-history)', ...headers } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const text = await r.text();
  writeFileSync(p, text);
  return text;
}

/** entity name → { code, byYear: Map<year, TWh> } */
async function fetchOwid(fuel) {
  const rows = parseCsv(await cached(`${fuel}-production.csv`, OWID_URL(fuel)));
  const header = rows.shift();
  const ei = header.indexOf('Entity'), ci = header.indexOf('Code'), yi = header.indexOf('Year');
  const vi = header.findIndex((c) => c.toLowerCase() === fuel);
  if ([ei, ci, yi, vi].some((i) => i < 0)) throw new Error(`OWID ${fuel}: unexpected columns ${header.join(',')}`);
  const entities = new Map();
  for (const r of rows) {
    const year = Number(r[yi]), value = Number(r[vi]);
    if (!Number.isInteger(year) || !Number.isFinite(value)) continue;
    const code = r[ci], name = r[ei];
    const historical = name in SUCCESSORS;
    if (!/^[A-Z]{3}$/.test(code) && !historical) continue; // regional aggregates (Europe, OPEC, World …)
    if (!entities.has(name)) entities.set(name, { code: historical ? name : code, name, byYear: new Map() });
    entities.get(name).byYear.set(year, value);
  }
  log(`OWID ${fuel}: ${entities.size} entities`);
  return entities;
}

/** EIA annual U.S. crude production (thousand barrels) → Map<year, kbbl>, parsed from the "decade table". */
async function fetchEiaUs() {
  const html = await cached('eia-us-crude-annual.html', EIA_URL);
  const byYear = new Map();
  const rowRe = /<tr[^>]*>\s*<td[^>]*>(?:&nbsp;|\s)*(\d{4})'s\s*<\/td>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = rowRe.exec(html))) {
    const decade = Number(m[1]);
    const cells = [...m[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1].replace(/<[^>]+>/g, '').replace(/[,\s]/g, ''));
    cells.forEach((cell, i) => { if (/^\d+$/.test(cell)) byYear.set(decade + i, Number(cell)); });
  }
  if (!byYear.has(1859) || !byYear.has(1900)) throw new Error('EIA page: could not parse the annual table (layout changed?)');
  log(`EIA US crude: ${byYear.size} years (${Math.min(...byYear.keys())}–${Math.max(...byYear.keys())})`);
  return byYear;
}

function labelPoints() {
  const points = new Map(Object.entries(FALLBACK_POINTS));
  if (existsSync(COUNTRIES_GEOJSON)) {
    const fc = JSON.parse(readFileSync(COUNTRIES_GEOJSON, 'utf8'));
    for (const f of fc.features) points.set(f.properties.code, [f.properties.lx, f.properties.ly]);
  } else log(`warning: ${COUNTRIES_GEOJSON} missing (run npm run fetch:trade) – only fallback label points available`);
  return points;
}

/** Linear interpolation of [[year, value], …] onto every year in range. */
function interpolate(points, from, to) {
  const out = new Map();
  for (let y = from; y <= to; y++) {
    const i = points.findIndex(([py]) => py >= y);
    if (i < 0) break;
    const [y1, v1] = points[i];
    if (y1 === y || i === 0) { out.set(y, y1 === y ? v1 : null); continue; }
    const [y0, v0] = points[i - 1];
    out.set(y, v0 + ((v1 - v0) * (y - y0)) / (y1 - y0));
  }
  return out;
}

export async function build() {
  const [oil, gas, eiaUs, eia] = await Promise.all([fetchOwid('oil'), fetchOwid('gas'), fetchEiaUs(), fetchEiaEnergy()]);
  const points = labelPoints();

  // US before 1900: EIA barrels scaled so that 1900 equals OWID (TWh per barrel differs slightly between sources)
  const usa = oil.get('United States');
  const scale = usa.byYear.get(1900) / eiaUs.get(1900);
  log(`US pre-1900 scale: ${round(scale * 1000, 3)} TWh per million barrels (EIA 1900 = ${eiaUs.get(1900)} kbbl, OWID 1900 = ${round(usa.byYear.get(1900), 1)} TWh)`);
  for (let y = START_YEAR; y < 1900; y++) if (eiaUs.has(y)) usa.byYear.set(y, eiaUs.get(y) * scale);

  // Russian Empire before 1900 (approximate) is attached to the USSR series
  const ussr = oil.get('USSR');
  for (const [y, mt] of interpolate(RUSSIA_PRE_1900_MT, 1863, 1899)) if (mt != null) ussr.byYear.set(y, mt * TWH_PER_MTOE);
  ussr.approxUntil = 1899;

  // historical entities only count in years when none of their successors reports (avoids USSR + Russia double counting)
  for (const [fuel, fuelMap] of /** @type {[string, Map<string, any>][]} */ ([['oil', oil], ['gas', gas]])) {
    const byCode = new Map([...fuelMap.values()].map((e) => [e.code, e]));
    for (const [name, successors] of Object.entries(SUCCESSORS)) {
      const e = fuelMap.get(name);
      if (!e) continue;
      let dropped = 0;
      for (const year of [...e.byYear.keys()]) {
        if (successors.some((s) => (byCode.get(s)?.byYear.get(year) ?? 0) > 0)) { e.byYear.delete(year); dropped++; }
      }
      if (dropped) log(`${fuel} ${name}: dropped ${dropped} years overlapping successor states`);
    }
  }

  // from 1980: the EIA's figures (the Countries panel's), OWID's older years scaled to meet them
  const unscaled = [];
  let joined = 0;
  for (const [fuel, fuelMap] of /** @type {[string, Map<string, any>][]} */ ([['oil', oil], ['gas', gas]])) {
    for (const e of fuelMap.values()) {
      const r = joinAtEia(e.byYear, eia.get(e.code)?.[fuel]);
      e.byYear = r.byYear;
      if (r.joinYear) joined++;
      if (r.joinYear && r.scale === 1 && Math.max(...r.byYear.values()) > 50) unscaled.push(`${fuel} ${e.name}`);
    }
  }
  const owidCodes = new Set([...oil.values(), ...gas.values()].map((e) => e.code));
  // three-letter codes are countries (aggregates have four); the EIA's former states are OWID's historical entities
  const missing = [...eia].filter(([code, s]) => code.length === 3 && !['SUN', 'YUG', 'CSK', 'DDR', 'SCG'].includes(code) && !owidCodes.has(code) && Math.max(0, ...s.oil.values(), ...s.gas.values()) > 50).map(([code]) => code);
  log(`EIA from 1980: ${joined} country series joined${unscaled.length ? `; not scaled (sources too far apart where they meet): ${unscaled.join(', ')}` : ''}${missing.length ? `; EIA producers without an OWID series (left out): ${missing.join(', ')}` : ''}`);
  // the figures end with the EIA's latest year
  const to = Math.max(...[...eia.get('WORL').oil].filter(([, v]) => v > 0).map(([y]) => y));
  const names = new Set([...oil.keys(), ...gas.keys()]);
  const countries = [];
  for (const name of names) {
    const o = oil.get(name), g = gas.get(name);
    const code = (o ?? g).code;
    const years = [...(o?.byYear.keys() ?? []), ...(g?.byYear.keys() ?? [])].filter((y) => ((o?.byYear.get(y) ?? 0) > 0 || (g?.byYear.get(y) ?? 0) > 0));
    if (!years.length) continue;
    const from = Math.min(...years);
    const point = HISTORICAL[name] ? [HISTORICAL[name].lon, HISTORICAL[name].lat] : points.get(code);
    if (!point) { log(`warning: no label point for ${name} (${code}) – skipped`); continue; }
    const series = (e) => Array.from({ length: to - from + 1 }, (_, i) => { const v = e?.byYear.get(from + i); return v == null ? null : round(v, 1); });
    countries.push({
      code,
      name: HISTORICAL[name]?.name ?? name,
      lon: point[0],
      lat: point[1],
      from,
      oil: series(o),
      gas: series(g),
      ...(o?.approxUntil ? { approxUntil: o.approxUntil } : {}),
    });
  }
  countries.sort((a, b) => a.name.localeCompare(b.name));

  // World: the sum of the country series, so shares add up. The EIA's own world total is no use before 1992
  // (1980–1983 hold only the US, the USSR has no oil); from 1992 the sum is within 1 % of it (the EIA has no
  // recent figure for Guyana, which keeps OWID's).
  const world = { oil: [], gas: [] };
  for (let y = START_YEAR; y <= to; y++) {
    const sum = (fuel) => countries.reduce((s, c) => s + (c[fuel][y - c.from] ?? 0), 0);
    world.oil.push(round(sum('oil'), 1));
    world.gas.push(round(sum('gas'), 1));
  }

  const snapshot = {
    source: 'From 1980: U.S. EIA International Energy Statistics, as in the Countries panel. Before: Our World in Data – fossil fuel production (Etemad & Luciani, World Energy Production 1800–1985, via The Shift Project; Energy Institute Statistical Review), scaled to meet the EIA in 1980. U.S. 1859–1899 from the U.S. EIA; Russian Empire before 1900 approximate.',
    sourceUrl: 'https://www.eia.gov/international/data/world',
    licence: 'U.S. EIA data public domain; Our World in Data CC BY 4.0',
    fetchedAt: new Date().toISOString(),
    unit: 'TWh',
    note: 'Annual production in energy terms (TWh). Country series start when the source first reports output; the USSR is shown as one unit until its successor states report separately (1985). Values before 1900 are approximate. From 1980 the figures are the EIA\'s (gas at gross calorific value); earlier years are OWID\'s, scaled per country to meet them.',
    from: START_YEAR,
    to,
    world,
    countries,
  };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(snapshot));
  log(`wrote ${countries.length} series ${START_YEAR}–${to} → ${OUT} (${Math.round(JSON.stringify(snapshot).length / 1024)} kB)`);
}

runIfMain(import.meta.url, build);
