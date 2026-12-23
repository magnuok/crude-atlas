#!/usr/bin/env node
/**
 * What countries emit through oil and gas → public/data/country-emissions.json.
 *
 *   burning     Global Carbon Project, fossil CO₂ emissions (Zenodo 5569234, CC BY 4.0): CO₂ from the oil and gas a
 *               country burns and from flaring, Mt a year. Coal, cement and totals are left out: this is an oil & gas atlas.
 *   reported    OSPAR, discharges and emissions from offshore installations (copyright waived): CO₂ and methane of
 *               Norway, the UK, Denmark and the Netherlands from 2015. Offshore only.
 *   estimate    Climate TRACE API v7 (CC BY 4.0): CO₂e of oil and gas production and transport, on land and offshore,
 *               per country from 2021 to the last year with all its months; without refineries.
 *
 * Burning and producing overlap (gas burned on platforms, flaring): never add them. The build stops, and the published
 * file stays, when a source has changed shape (countryEmissionsCore.mjs).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { dataDir, fetchRetry, makeLog, parseCsv, runIfMain } from './lib.mjs';
import { emissionsProblems, lastFullYear, readBurning, readOspar, readRankings } from './countryEmissionsCore.mjs';
import { readXlsx, zipEntries } from './xlsx.mjs';

const OUT = dataDir('country-emissions.json');
const log = makeLog('country-emissions');
/** Zenodo answers 403 to a request without a User-Agent of its own */
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };
const ZENODO = 'https://zenodo.org/api/records/5569234/versions/latest';
const OSPAR = (year) => `https://odims.ospar.org/en/submissions/ospar_discharges_offshore_${year}_01/`;
const CLIMATE_TRACE = (year, from = '01') => `https://api.climatetrace.org/v7/rankings/countries?start=${year}-${from}-01&end=${year}-12-31&gas=co2e_100yr&subsectors=oil-and-gas-production,oil-and-gas-transport`;
const ESTIMATE_FROM = 2021;
/** A country whose production emits less than this in every year (Mt CO₂e) has no estimate */
const MIN_ESTIMATE = 0.01;

async function get(url, { missing = false } = {}) {
  const r = await fetchRetry(url, { headers: HEADERS });
  if (missing && r.status === 404) return null;
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

async function burning() {
  const record = await (await get(ZENODO)).json();
  const file = record.files?.find((f) => f.key.endsWith('_MtCO2_flat.csv'));
  if (!file) throw new Error(`Global Carbon Project: no …_MtCO2_flat.csv in Zenodo record ${record.id}`);
  log(`Global Carbon Project: ${file.key} (Zenodo ${record.id})`);
  return readBurning(parseCsv(await (await get(file.links.self)).text()));
}

/** The newest edition: published each year, some months after the year it covers. */
async function reported(lastYear) {
  for (let year = lastYear; year > lastYear - 4; year--) {
    const page = await get(OSPAR(year), { missing: true });
    if (!page) continue;
    const href = (await page.text()).match(/href="([^"]+\.zip)"/i)?.[1];
    if (!href) throw new Error(`OSPAR: no .zip on ${OSPAR(year)}`);
    const zip = zipEntries(Buffer.from(await (await get(new URL(href, OSPAR(year)).href)).arrayBuffer()));
    const name = [...zip.keys()].find((k) => /Part_?B.*\.xlsx$/i.test(k));
    const sheet = name && readXlsx(zip.get(name)(), { sheets: (s) => s === 'PtBTb6' }).get('PtBTb6');
    if (!sheet) throw new Error(`OSPAR: no sheet PtBTb6 in ${href}`);
    log(`OSPAR: edition ${year}`);
    return readOspar(sheet);
  }
  throw new Error(`OSPAR: no edition from ${lastYear - 3} to ${lastYear}`);
}

/** Map<ISO3, (Mt CO₂e | null)[]>, a value per year from ESTIMATE_FROM. */
async function estimates(thisYear) {
  const lastYear = await lastFullYear(async (y) => (await get(CLIMATE_TRACE(y, '12'))).json(), thisYear - 1, ESTIMATE_FROM);
  log(`Climate TRACE: full years to ${lastYear}`);
  const years = Array.from({ length: lastYear - ESTIMATE_FROM + 1 }, (_, i) => ESTIMATE_FROM + i);
  const perYear = await Promise.all(years.map(async (y) => readRankings(await (await get(CLIMATE_TRACE(y))).json())));
  const codes = new Set(perYear.flatMap((m) => [...m.keys()]));
  return new Map([...codes].map((c) => [c, perYear.map((m) => m.get(c) ?? null)]));
}

export async function build() {
  const thisYear = new Date().getUTCFullYear();
  const [{ world, countries: burnt }, ospar, traced] = await Promise.all([burning(), reported(thisYear - 1), estimates(thisYear)]);
  const countries = [...burnt].map(([code, c]) => {
    const co2e = traced.get(code);
    return {
      code,
      ...c,
      ...(ospar.has(code) ? { reported: ospar.get(code) } : {}),
      ...(co2e?.some((v) => v >= MIN_ESTIMATE) ? { estimate: { from: ESTIMATE_FROM, co2e } } : {}),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const problems = emissionsProblems({ world, countries });
  if (problems.length) throw new Error(`implausible figures: ${problems.join('; ')}`);
  const without = [...traced].filter(([code, v]) => !burnt.has(code) && v.some((x) => x >= 1)).map(([code]) => code);
  if (without.length) log(`::warning::producers without a burning figure (left out): ${without.join(', ')}`);

  const file = {
    fetchedAt: new Date().toISOString(),
    unit: 'Mt CO₂ a year; estimate: Mt CO₂e; reported.ch4: kt methane',
    note: 'oil, gas, flaring: CO₂ from burning oil and gas and from flaring in the country. reported: CO₂ and methane of its offshore oil and gas installations. estimate: CO₂e (100 years) of oil and gas production and transport, without refineries. Arrays start in `from`; null = no figure. Burning and producing overlap.',
    sources: [
      { name: 'Global Carbon Project', url: 'https://zenodo.org/records/5569234', licence: 'CC BY 4.0' },
      { name: 'OSPAR Commission', url: 'https://odims.ospar.org/', licence: 'copyright waived' },
      { name: 'Climate TRACE', url: 'https://climatetrace.org/', licence: 'CC BY 4.0' },
    ],
    world,
    countries,
  };
  const text = JSON.stringify(file);
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, text);
  const osparYears = ospar.get('NOR');
  log(`${countries.length} countries; burning to ${world.from + world.oil.length - 1}, reported to ${osparYears.from + osparYears.co2.length - 1} → ${OUT} (${Math.round(gzipSync(text).length / 1000)} kB compressed)`);
}

runIfMain(import.meta.url, build);
