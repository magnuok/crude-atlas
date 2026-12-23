#!/usr/bin/env node
/**
 * CO₂ per oil and gas site, as a supplementary layer: public/data/extra/site-emissions/<region>.geojson + index.json.
 *
 *   Norway, Denmark, Netherlands   EU emissions trading register, the Commission's yearly workbook – CC BY 4.0
 *   UK                             National Atmospheric Emissions Inventory, point sources – OGL v3
 *   by hand                        scripts/siteEmissionsList.mjs: which field, platform or plant each site is
 *
 * Positions come from the atlas (the published snapshots in public/data). Each country is read on its own: one that fails
 * keeps its last published sites and is reported (index.json `problems` → manifest → `node scripts/build.mjs --failures`).
 *
 * Usage: node scripts/fetch-site-emissions.mjs   (normally via scripts/build.mjs site-emissions)
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dataDir, fc, fetchRetry, labelPoint, makeLog, round, runIfMain, writer } from './lib.mjs';
import { fixFacility } from './facilityFixes.mjs';
import { fieldHosts } from './hosts.mjs';
import { againstOspar, combineSites, inventoryRows, readInventory, readRegister, sitesOf, unlisted } from './siteEmissionsCore.mjs';
import { IGNORE, SITES } from './siteEmissionsList.mjs';
import { readXlsx } from './xlsx.mjs';

const log = makeLog('site-emissions');
const DATA = path.resolve('public/data');
const PUBLISHED = path.join(DATA, 'extra/site-emissions');
const CACHE = path.resolve('.cache/naei');
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; crude-atlas data build)' };

async function get(url) {
  const r = await fetchRetry(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

/** The link on `page` with the highest year in the file name: a new edition each year, at a new address. */
async function newest(page, pattern) {
  const html = await (await get(page)).text();
  const links = [...html.matchAll(/href="([^"]+)"/g)].flatMap(([, href]) => { const year = pattern.exec(href)?.[1]; return year ? [{ year: Number(year), url: new URL(href.replace(/&amp;/g, '&'), page).href }] : []; });
  if (!links.length) throw new Error(`no workbook found on ${page}`);
  return links.sort((a, b) => b.year - a.year)[0];
}

async function register() {
  const { year, url } = await newest('https://climate.ec.europa.eu/areas-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en', /verified_emissions_(\d{4})_en\.xlsx/i);
  const sheet = readXlsx(Buffer.from(await (await get(url)).arrayBuffer()), { sheets: (s) => s === 'data' }).get('data');
  if (!sheet) throw new Error('the EU register\'s workbook has no sheet "data"');
  log(`EU register: edition ${year}`);
  return readRegister(sheet);
}

/** The workbook is over 100 MB: the rows used are kept per edition, and it is downloaded only for a new one. */
async function inventory() {
  const { year, url } = await newest('https://naei.energysecurity.gov.uk/data/maps/emissions-point-sources', /NAEIPointsSources_(\d{4})[^/"]*\.xlsx/i);
  // the address has the month of publishing: a corrected edition of the same year is a new one
  const cached = path.join(CACHE, `${new URL(url).pathname.split('/').slice(-2).join('-')}.json`);
  if (!existsSync(cached)) {
    const sheet = readXlsx(Buffer.from(await (await get(url)).arrayBuffer()), { sheets: (s) => s === 'GHGs' }).get('GHGs');
    if (!sheet) throw new Error('the UK inventory\'s workbook has no sheet "GHGs"');
    await mkdir(CACHE, { recursive: true });
    await writeFile(cached, JSON.stringify(inventoryRows(sheet)));
  }
  log(`UK inventory: edition ${year}`);
  return readInventory(JSON.parse(await readFile(cached, 'utf8')));
}

const features = async (file) => (existsSync(path.join(DATA, file)) ? JSON.parse(await readFile(path.join(DATA, file), 'utf8')).features : []);

/** Positions of the atlas objects the sites belong to, by id; a field is on its main installation. */
async function places() {
  const at = new Map();
  for (const region of ['no', 'uk', 'dk', 'eu']) {
    const fields = await features(`${region}/fields.geojson`), facilities = await features(`${region}/facilities.geojson`);
    const hosts = fieldHosts(fields, facilities);
    for (const f of fields) if (f.geometry) at.set(f.properties.id, hosts.get(f.properties.id)?.coords ?? labelPoint(f.geometry));
    // without the plants the tiles leave out (scripts/facilityFixes.mjs)
    const plants = (await features(`extra/ogim/${region}.geojson`)).filter((f) => fixFacility(f.properties));
    for (const f of [...facilities, ...plants]) if (f.geometry?.type === 'Point') at.set(f.properties.id, f.geometry.coordinates);
  }
  if (!at.size) throw new Error('no fields or platforms in public/data: build the regions first');
  return (id) => at.get(id)?.map((v) => round(v, 4)) ?? null;
}

async function published() {
  if (!existsSync(PUBLISHED)) return [];
  const names = (await readdir(PUBLISHED)).filter((n) => n.endsWith('.geojson'));
  return (await Promise.all(names.map((n) => features(`extra/site-emissions/${n}`)))).flat();
}

const officialTotals = async () => (existsSync(path.join(DATA, 'country-emissions.json')) ? JSON.parse(await readFile(path.join(DATA, 'country-emissions.json'), 'utf8')).countries : null);

export async function build() {
  const outDir = dataDir('extra', 'site-emissions');
  const write = writer(outDir);
  const [place, previous, official, eu, uk] = await Promise.all([
    places(), published(), officialTotals(), register().catch((error) => ({ error })), inventory().catch((error) => ({ error })),
  ]);
  /** @type {Record<string, {features?: any[], problems?: string[], error?: Error}>} */
  const results = {};
  for (const [country, records] of Object.entries({ NO: eu, DK: eu, NL: eu, UK: uk })) {
    try {
      if ('error' in records) throw records.error;
      const r = sitesOf(country, SITES, records, { place, previous });
      const apart = againstOspar(country, r.features, official);
      results[country] = { features: r.features, problems: [...r.problems, ...(apart ? [apart] : []), ...unlisted(country, records, { sites: SITES, ignore: IGNORE })] };
    } catch (error) {
      results[country] = { error };
    }
    const mine = results[country].features;
    log(`${country}: ${results[country].error?.message ?? `${mine.length} sites, ${mine.reduce((sum, f) => sum + f.properties.latest, 0).toFixed(1)} Mt in ${mine[0]?.properties.year}`}`);
  }
  const { features: sites, problems } = combineSites(results, previous);
  for (const p of problems) log(`to look at – ${p}`);

  const regions = {};
  for (const f of sites) (regions[f.properties.id.split('-')[0]] ??= []).push(f);
  await mkdir(outDir, { recursive: true });
  for (const [region, list] of Object.entries(regions)) await write(`${region}.geojson`, fc(list));
  await writeFile(path.join(outDir, 'index.json'), JSON.stringify({
    id: 'site-emissions',
    fetchedAt: new Date().toISOString(),
    source: 'EU emissions trading register, National Atmospheric Emissions Inventory',
    regions: Object.fromEntries(Object.entries(regions).map(([r, list]) => [r, list.length])),
    counts: { sites: sites.length, reported: sites.filter((f) => f.properties.reported).length },
    problems,
  }, null, 1));
}

runIfMain(import.meta.url, build);
