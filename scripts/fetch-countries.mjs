#!/usr/bin/env node
/**
 * Annual country-level oil and gas production and consumption, energy-equivalent TWh/year.
 *
 * Source: U.S. Energy Information Administration, International Energy Statistics – the bulk file
 * https://www.eia.gov/opendata/bulk/INTL.zip (no API key needed; US federal government data, public
 * domain). Series used, in quadrillion Btu (× 293.071 = TWh):
 *   INTL.4415-1-<ISO3>-QBTU.A  total energy production from petroleum and other liquids
 *   INTL.4415-2-<ISO3>-QBTU.A  total energy consumption from petroleum and other liquids
 *   INTL.4413-1-<ISO3>-QBTU.A  total energy production from natural gas
 *   INTL.4413-2-<ISO3>-QBTU.A  total energy consumption from natural gas
 * …and the physical volumes the panel shows as official production (scripts/eiaCore.mjs): liquids in kb/d
 * (annual and the last 12 months), crude and condensate in kb/d, dry gas in bcm – per country and for the world.
 * Until Dec 2026 this came from Our World in Data (Energy Institute Statistical Review), whose terms do
 * not allow commercial reuse without permission – see docs/LICENSING.md.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dataDir, fetchRetry, makeLog, round, runIfMain } from './lib.mjs';
import { TWH_PER_QUAD, volumes } from './eiaCore.mjs';
import { zipEntries } from './xlsx.mjs';

const OUT = dataDir('countries.json');
const log = makeLog('countries');
const URL = 'https://www.eia.gov/opendata/bulk/INTL.zip';
const CACHE = path.resolve('.cache/eia/INTL.zip');
const SERIES = {
  '4415-1': ['oilProductionTwh', 'oilProductionYear'],
  '4415-2': ['oilConsumptionTwh', 'oilConsumptionYear'],
  '4413-1': ['gasProductionTwh', 'gasProductionYear'],
  '4413-2': ['gasConsumptionTwh', 'gasConsumptionYear'],
};

/** The bulk file is ~25 MB and changes a few times a year: re-download when older than a week. Also used by fetch-history.mjs. */
export async function bulkFile() {
  const fresh = existsSync(CACHE) && Date.now() - (await stat(CACHE)).mtimeMs < 7 * 86400e3;
  if (!fresh) {
    log('downloading', URL);
    const r = await fetchRetry(URL, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' } });
    if (!r.ok) throw new Error(`${URL}: HTTP ${r.status}`);
    await mkdir(path.dirname(CACHE), { recursive: true });
    await writeFile(CACHE, Buffer.from(await r.arrayBuffer()));
  }
  const [[, read]] = zipEntries(await readFile(CACHE));
  return read().toString('utf8');
}

export async function build() {
  const text = await bulkFile();
  const countries = new Map();
  let series = 0, latestYear = 0;
  const volumeSeries = [];
  for (const line of text.split('\n')) {
    if (/"series_id":\s*"INTL\.(53-1|57-1|26-1)-/.test(line)) volumeSeries.push(JSON.parse(line));
    if (!line.includes('-QBTU.A"')) continue;
    const s = JSON.parse(line);
    const m = String(s.series_id ?? '').match(/^INTL\.(\d+-\d+)-([A-Z]{3})-QBTU\.A$/);
    if (!m || !SERIES[m[1]] || !Array.isArray(s.data)) continue;
    const [valueKey, yearKey] = SERIES[m[1]];
    // newest year with a number ("--", "NA" … mark missing values)
    const [year, value] = s.data
      .map(([y, v]) => [Number(y), typeof v === 'number' ? v : Number(v)])
      .filter(([y, v]) => Number.isInteger(y) && Number.isFinite(v))
      .sort((a, b) => b[0] - a[0])[0] ?? [];
    if (!year) continue;
    const name = String(s.name).split(',').slice(1, -1).join(',').trim();
    if (!countries.has(m[2])) countries.set(m[2], { code: m[2], name });
    const c = countries.get(m[2]);
    c[yearKey] = year;
    c[valueKey] = round(value * TWH_PER_QUAD, 3);
    series++;
    latestYear = Math.max(latestYear, year);
  }
  if (countries.size < 150) throw new Error(`only ${countries.size} countries in ${URL} – format changed?`);
  // EIA also has groups (World, OPEC, regions) with three-letter codes – keep only countries that have a name
  // …and historical entities (East Germany, USSR …) that stopped reporting long ago
  const current = (c) => Math.max(...Object.entries(c).filter(([k]) => k.endsWith('Year')).map(([, v]) => v)) >= 2000;
  const list = [...countries.values()].filter(current).filter((c) => !/^(World|OPEC|Non-OPEC|OECD|Non-OECD|Africa|Asia|Europe|Eurasia|Middle East|.*America|Australia and Oceania|IEO|.*Union|Persian Gulf|Former)/i.test(c.name));
  const vol = volumes(volumeSeries);
  for (const c of list) Object.assign(c, vol.get(c.code));
  const world = vol.get('WORL');
  if (!world?.liquidsKbd || !world?.gasBcm) log(`::warning::no world oil or gas volumes in ${URL} (${volumeSeries.length} volume series) – the panel falls back to the sum of the fields`);
  else log(`world: ${world.liquids12Kbd ?? world.liquidsKbd} kb/d liquids (${world.liquids12To ?? world.liquidsYear}), ${world.gasBcm} bcm gas (${world.gasYear}); volumes for ${list.filter((c) => c.liquidsKbd || c.gasBcm).length} countries`);
  const snapshot = {
    source: 'U.S. Energy Information Administration (EIA), International Energy Statistics',
    sourceUrl: 'https://www.eia.gov/international/data/world',
    licence: 'Public domain (U.S. government data)',
    fetchedAt: new Date().toISOString(),
    unit: 'TWh/year',
    note: 'Latest available annual values (EIA "total energy production/consumption from petroleum and other liquids / natural gas", quadrillion Btu converted to TWh). Reference years can differ by country and series; oil and gas are energy-equivalent totals, not physical volumes.',
    volumes: 'liquidsKbd: total petroleum and other liquids production (crude, condensate, NGL, biofuels, refinery gain), thousand barrels a day; liquids12Kbd: its average over the 12 months to liquids12To; crudeKbd: crude oil including lease condensate; gasBcm: dry natural gas production, billion cubic metres a year.',
    world: world ? { code: 'WORL', name: 'World', ...world } : null,
    countries: list.sort((a, b) => a.name.localeCompare(b.name)),
  };
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(snapshot));
  log(`${series} series, ${list.length} countries, latest year ${latestYear} → ${OUT}`);
}

runIfMain(import.meta.url, build);
