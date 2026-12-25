#!/usr/bin/env node
/**
 * Climate TRACE – greenhouse-gas emissions of oil & gas operations (CC BY 4.0), as a supplementary
 * layer: public/data/extra/emissions/<region>.geojson + index.json.
 *
 * API v7 (https://api.climatetrace.org/v7/sources, no key), sector "fossil-fuel-operations":
 *   oil-and-gas-refining     one source per refinery (~730)
 *   oil-and-gas-production   one source per basin and resource type ("Norway_Northern North Sea_
 *   oil-and-gas-transport    Conventional shelf") – modelled basin totals, not single fields; the two
 *                            are merged into one "upstream & midstream" point per basin
 * Emissions: CO₂e (100-year GWP) per year for the full years available, plus methane for the latest
 * year. Activity, capacity and emission factors are licence-restricted in the API and not used.
 *
 * Usage: node scripts/fetch-climatetrace.mjs   (normally via scripts/build.mjs emissions)
 */
import { existsSync } from 'node:fs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { regionOfPlace } from './sources.mjs';
import { runsOf } from './refineryRuns.mjs';
import { dataDir, makeLog, round, runIfMain, slug, writer } from './lib.mjs';

const log = makeLog('climatetrace');
const API = 'https://api.climatetrace.org/v7/sources';
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const FIRST_YEAR = 2021;
// built by the manual "trade" source – not part of a staged build (DATA_OUT), so fall back to the published snapshot
const COUNTRIES_GEOJSON = [dataDir('countries.geojson'), path.resolve('public/data/countries.geojson')].find((p) => existsSync(p)) ?? dataDir('countries.geojson');
// countries.geojson lacks some small states and abbreviates others (Natural Earth "name")
const ISO3_EXTRA = { SGP: 'Singapore', BHR: 'Bahrain', MTQ: 'Martinique', CUW: 'Curaçao' };
const NE_ALIAS = {
  'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Dominican Rep.': 'Dominican Republic', 'Eq. Guinea': 'Equatorial Guinea',
  'S. Sudan': 'South Sudan', 'Dem. Rep. Congo': 'Democratic Republic of the Congo', 'Central African Rep.': 'Central African Republic',
};
const SUBSECTORS = ['oil-and-gas-refining', 'oil-and-gas-production', 'oil-and-gas-transport'];

async function get(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= 4) throw new Error(`${url}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 3000 * i));
    }
  }
}
const sources = async (subsector, year, gas = 'co2e_100yr') =>
  (await get(`${API}?subsectors=${subsector}&year=${year}&gas=${gas}&limit=10000`)) ?? [];

const STATES = {
  AK: 'Alaska', AL: 'Alabama', AR: 'Arkansas', AZ: 'Arizona', CA: 'California', CO: 'Colorado', FL: 'Florida', KS: 'Kansas', KY: 'Kentucky',
  LA: 'Louisiana', MD: 'Maryland', MI: 'Michigan', MO: 'Missouri', MS: 'Mississippi', MT: 'Montana', ND: 'North Dakota', NE: 'Nebraska',
  NM: 'New Mexico', NV: 'Nevada', NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WY: 'Wyoming',
};
const US_NAME = /^(.+?)(?:\s+((?:Extra-Heavy|Ultra-Light|Heavy|Medium|Light) Oil|(?:Dry|Wet|Acid|Coal-bed) Gas|Condensate))?(?:\s+([A-Z]{2}))?(?:\s+\((.+)\))?$/;

/**
 * Climate TRACE's name of a production area → the name shown, and whether it is offshore.
 *   "Norway_Northern North Sea_Conventional shelf"  →  "Northern North Sea – conventional shelf"
 *   "Williston Light Oil ND (Bakken)" (USA)         →  "Williston (Bakken) – light oil, North Dakota"
 */
export function basinName(raw, iso3 = 'USA') {
  const text = String(raw).trim();
  const [, basin = '', resource = ''] = text.split('_').map((s) => s.trim());
  if (basin) {
    const kind = /^OtherResources$/i.test(resource) ? '' : resource.toLowerCase();
    return { name: [/^OtherBasins$/i.test(basin) ? 'Other basins' : basin, kind].filter(Boolean).join(' – '), offshore: /shelf|deep ?water|offshore/i.test(kind) };
  }
  const m = US_NAME.exec(text);
  const [, area, fluid, code, within = ''] = m ?? [];
  if (!area || !(fluid || code)) return { name: text, offshore: false };
  const state = iso3 === 'USA' ? STATES[code] ?? code : '';
  const gulf = /^(Ultra Deep|Deep|Mid|Shallow) Water$/.test(area);
  const play = gulf ? `US Gulf, ${area.toLowerCase()}` : /^Remaining .*Other Basin$/.test(area) ? 'Other basins' : area;
  // "Mid-Continent Other", "Rockies Other Mission Canyon", "Remaining Los Angeles Basin", "Offshore Ventura Basin"
  const part = /^Remaining /.test(within) ? 'other fields' : /^Offshore /.test(within) ? 'offshore' : within.replace(/^(.+) Other$/, 'other $1').replace(/^.*\bOther\b\s*/, '');
  const named = part && part !== area && part !== state ? `${play} (${part})` : play;
  return { name: [named, [fluid?.toLowerCase(), state].filter(Boolean).join(', ')].filter(Boolean).join(' – '), offshore: gulf || part === 'offshore' };
}

export async function build() {
  const outDir = dataDir('extra', 'emissions');
  const write = writer(outDir);
  // ISO3 → country name as used by the region registry (Natural Earth names from countries.geojson)
  const names = new Map(JSON.parse(await readFile(COUNTRIES_GEOJSON, 'utf8')).features.map((f) => [f.properties.code, f.properties.name]));

  // the last full year: the API also serves the running year with only part of it modelled
  const thisYear = new Date().getUTCFullYear();
  let lastYear = thisYear - 1;
  while (lastYear > FIRST_YEAR && !(await sources('oil-and-gas-refining', lastYear)).length) lastYear--;
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

  const series = new Map(); // key → { sub, src, vols: Map<year, t> }
  for (const sub of SUBSECTORS) {
    for (const y of years) {
      for (const s of await sources(sub, y)) {
        const k = `${sub}|${s.id}`;
        if (!series.has(k)) series.set(k, { sub, src: s, vols: new Map(), ch4: 0, runs: new Map(), cap: null });
        series.get(k).vols.set(y, (series.get(k).vols.get(y) ?? 0) + (s.emissionsQuantity || 0));
        if (s.activityUnits === 'BBL') series.get(k).runs.set(y, s.activity);
        if (s.capacity > 0 && s.capacityUnits === 'BBL per day') series.get(k).cap = s.capacity;
      }
    }
    for (const s of await sources(sub, lastYear, 'ch4')) {
      const e = series.get(`${sub}|${s.id}`);
      if (e) e.ch4 = s.emissionsQuantity || 0;
    }
    log(`${sub}: ${[...series.values()].filter((e) => e.sub === sub).length} sources`);
  }

  // one point per refinery; production + transport merged per basin (same name and centroid)
  const points = new Map();
  for (const e of series.values()) {
    const upstream = e.sub !== 'oil-and-gas-refining';
    const k = upstream ? `basin|${e.src.name}` : `ref|${e.src.id}`;
    if (!points.has(k)) points.set(k, { upstream, src: e.src, total: new Map(), production: 0, transport: 0, ch4: 0, ...(upstream ? {} : { runs: runsOf(e.runs, years), cap: e.cap }) });
    const p = points.get(k);
    for (const [y, v] of e.vols) p.total.set(y, (p.total.get(y) ?? 0) + v);
    if (e.sub === 'oil-and-gas-production') p.production += e.vols.get(lastYear) ?? 0;
    if (e.sub === 'oil-and-gas-transport') p.transport += e.vols.get(lastYear) ?? 0;
    p.ch4 += e.ch4;
  }

  const perRegion = new Map();
  const unknown = new Map();
  let total = 0;
  for (const p of points.values()) {
    const { longitude: lon, latitude: lat } = p.src.centroid ?? {};
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const ne = names.get(p.src.country) ?? ISO3_EXTRA[p.src.country] ?? p.src.country;
    const country = NE_ALIAS[ne] ?? ne;
    const { name, offshore } = p.upstream ? basinName(p.src.name, p.src.country) : { name: p.src.name, offshore: false };
    const reg = regionOfPlace(country, lon, lat, offshore);
    if (!reg) { unknown.set(country, (unknown.get(country) ?? 0) + 1); continue; }
    const vols = years.map((y) => round((p.total.get(y) ?? 0) / 1e6, 3)); // t → Mt CO₂e
    const latest = vols[vols.length - 1];
    if (Math.max(...vols) < 0.01) continue; // < 10 kt: noise at map scale
    total += latest;
    const feature = {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [round(lon, 4), round(lat, 4)] },
      properties: Object.fromEntries(Object.entries({
        id: `ctrace-${p.upstream ? slug(p.src.name) : p.src.id}`,
        kind: 'emission',
        src: 'emissions',
        country: reg.iso,
        name: p.upstream ? `${name} (${country})` : name,
        type: p.upstream ? 'Upstream & midstream (basin estimate)' : 'Refinery',
        basin: p.upstream || null,
        offshore: offshore || null,
        from: years[0],
        vols,
        latest,
        production: p.upstream ? round(p.production / 1e6, 3) : null,
        transport: p.upstream ? round(p.transport / 1e6, 3) : null,
        ch4: round(p.ch4 / 1e6, 4), // Mt CH₄
        runs: p.runs, // crude processed, thousand barrels a day for each year of `vols` (scripts/refineryRuns.mjs)
        runsCap: p.runs && p.cap ? round(p.cap / 1000, 1) : null, // capacity, thousand barrels a day
        sourceId: p.src.id,
      }).filter(([, v]) => v != null)),
    };
    perRegion.set(reg.region, [...(perRegion.get(reg.region) ?? []), feature]);
  }
  if (unknown.size) log(`sources in a country outside every region (skipped): ${[...unknown].map(([k, n]) => `${k} ${n}`).join(', ')}`);

  const regions = {};
  for (const [region, features] of [...perRegion].sort()) {
    await write(`${region}.geojson`, { type: 'FeatureCollection', features });
    regions[region] = features.length;
  }
  const counts = {
    sources: Object.values(regions).reduce((a, b) => a + b, 0),
    refineries: [...perRegion.values()].flat().filter((f) => !f.properties.basin).length,
    basins: [...perRegion.values()].flat().filter((f) => f.properties.basin).length,
  };
  if (counts.sources < 500) throw new Error(`only ${counts.sources} emission sources – API changed?`);
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, 'index.json'), JSON.stringify({
    id: 'emissions',
    fetchedAt: new Date().toISOString(),
    source: `Climate TRACE API v7 (${years[0]}–${lastYear})`,
    regions,
    counts,
    years: [years[0], lastYear],
    totalMt: round(total, 1),
  }, null, 1));
  log(`${counts.refineries} refineries + ${counts.basins} basins in ${Object.keys(regions).length} regions; ${round(total, 0)} Mt CO₂e in ${lastYear}`);
}

runIfMain(import.meta.url, build);
