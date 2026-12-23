#!/usr/bin/env node
/**
 * CO₂ storage in the North Sea countries, as a supplementary layer: public/data/extra/storage/<region>.geojson +
 * index.json. Areas with a stage (Storing, Permitted, Exploring), who runs them, and monthly injection where published.
 *
 *   Norway       Sodir DataService: storage licences (layer 3300) and monthly injection (table 9001) – NLOD 2.0
 *   UK           NSTA: carbon storage licences and permitted sites – OGL v3
 *   Netherlands  NLOG licence service, product CO2 – no licence stated
 *   Denmark      Danish Energy Agency: a map file per licence on its CO₂ storage page – no licence stated
 *   by hand      scripts/storageSites.mjs: sites and names the maps leave out
 *
 * Each country is read on its own: one that fails keeps its last published areas and is reported (index.json
 * `problems` → manifest → `node scripts/build.mjs --failures`).
 *
 * Usage: node scripts/fetch-storage.mjs   (normally via scripts/build.mjs storage)
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { arcgisQuery, dataDir, fc, getJson, makeLog, runIfMain, writer } from './lib.mjs';
import { mediaLinks, shapefiles } from './fetch-ens.mjs';
import { readShapefile, utmToWgs84 } from './shapefile.mjs';
import { combine, denmark, handSites, netherlands, norway, uk } from './storageCore.mjs';
import { LICENCES } from './storageSites.mjs';

const log = makeLog('storage');
const PUBLISHED = path.resolve('public/data/extra/storage');
/** ~30 m, as the UK's oil and gas areas */
const SIMPLIFY = { maxAllowableOffset: '0.0003', geometryPrecision: '5' };

const SODIR = 'https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer';
async function readNorway() {
  const licences = await arcgisQuery(`${SODIR}/3300`, { where: "baaKind in ('EXPLORATION LICENCE','EXPLOITATION LICENCE')", extra: SIMPLIFY, log });
  const injection = await arcgisQuery(`${SODIR}/9001`, { geometry: false, log });
  return norway(licences, injection);
}

const NSTA = 'https://services-eu1.arcgis.com/OZMfUznmLTnWccBc/arcgis/rest/services';
async function readUk() {
  const licences = await arcgisQuery(`${NSTA}/UKCS_current_carbon_storage_licences_(WGS84)/FeatureServer/0`, { extra: SIMPLIFY, log });
  const sites = await arcgisQuery(`${NSTA}/UKCS_current_carbon_storage_site_(WGS84)/FeatureServer/3`, { extra: SIMPLIFY, log });
  return uk(licences, sites);
}

const NLOG = 'https://www.gdngeoservices.nl/geoserver/nlog/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=nlog:gdw_ng_licence_utm&outputFormat=application/json&srsName=EPSG:4326';
const readNetherlands = async () => netherlands((await getJson(NLOG)).features);

const ENS = 'https://ens.dk/en/supply-and-consumption/licenses-exploration-and-storage-co2-including-environmental-consultation';
async function readDenmark() {
  const links = (await mediaLinks(ENS)).filter((l) => /\(zip file\)/i.test(l.text));
  const files = [];
  for (const link of links) {
    const number = /C20\d\d\/\d\d/.exec(link.text)?.[0];
    if (!number && !/^offshore/i.test(link.text)) continue;
    for (const shp of await shapefiles(link, `co2-${(number ?? 'offshore').replace('/', '-').toLowerCase()}`)) {
      // the offshore licences share one zip: which map is which licence is in the hand-kept list
      const file = path.basename(shp).replace(/\.shp$/i, '');
      const licence = number ?? Object.keys(LICENCES).find((k) => LICENCES[k].file === file) ?? file;
      const prj = await readFile(shp.replace(/\.shp$/i, '.prj'), 'latin1');
      const zone = Number(/UTM_Zone_(\d\d)N/i.exec(prj)?.[1]);
      if (!zone) throw new Error(`${licence}: unknown map projection ${prj.slice(0, 60)}`);
      const project = utmToWgs84({ zone, datum: /ED_?1950/i.test(prj) ? 'ED50' : 'ETRS89' });
      files.push({ licence, shapes: readShapefile(shp, { project }) });
    }
  }
  if (!files.length) throw new Error(`no licence maps found on ${ENS}`);
  return denmark(files);
}

/** The areas of the published snapshot, without those of the hand-kept list (they come from the list each time). */
async function published() {
  if (!existsSync(PUBLISHED)) return [];
  const byHand = new Set(handSites().map((f) => f.properties.id));
  const out = [];
  for (const name of await readdir(PUBLISHED)) {
    if (name.endsWith('.geojson')) out.push(...JSON.parse(await readFile(path.join(PUBLISHED, name), 'utf8')).features);
  }
  return out.filter((f) => !byHand.has(f.properties.id));
}

export async function build() {
  const outDir = dataDir('extra', 'storage');
  const write = writer(outDir);
  /** @type {Record<string, {features?: any[], problems?: string[], error?: Error}>} */
  const results = {};
  for (const [country, read] of Object.entries({ NO: readNorway, UK: readUk, NL: readNetherlands, DK: readDenmark })) {
    results[country] = await read().catch((error) => ({ error }));
    log(`${country}: ${results[country].error?.message ?? `${results[country].features.length} areas`}`);
  }
  const { features, problems } = combine(results, await published());
  features.push(...handSites());
  for (const p of problems) log(`to look at – ${p}`);

  const regions = {};
  for (const f of features) (regions[f.properties.id.split('-')[0]] ??= []).push(f);
  await mkdir(outDir, { recursive: true });
  for (const [region, list] of Object.entries(regions)) await write(`${region}.geojson`, fc(list));
  const count = (stage) => features.filter((f) => f.properties.stage === stage).length;
  await writeFile(path.join(outDir, 'index.json'), JSON.stringify({
    id: 'storage',
    fetchedAt: new Date().toISOString(),
    source: 'Sodir, NSTA, NLOG, Danish Energy Agency',
    regions: Object.fromEntries(Object.entries(regions).map(([r, list]) => [r, list.length])),
    counts: { areas: features.length, storing: count('Storing'), permitted: count('Permitted'), exploring: count('Exploring') },
    problems,
  }, null, 1));
  log(`${features.length} areas: ${count('Storing')} storing, ${count('Permitted')} permitted, ${count('Exploring')} exploring`);
}

runIfMain(import.meta.url, build);
