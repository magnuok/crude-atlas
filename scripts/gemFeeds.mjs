/**
 * The Global Energy Monitor and OOGPs files: downloaded once into .cache/gem and read from there.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { withoutEditorsMarks } from './gemText.mjs';
import { getBuffer, makeLog, savedCopy } from './lib.mjs';
import { zipEntries } from './xlsx.mjs';

export const URLS = {
  gogetAreas: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-interim-maps/main/trackers/ggit-goget/goget_areas_latest.geojson',
  gogetPoints: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-interim-maps/main/trackers/ggit-goget/goget_map_latest.geojson',
  goit: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-data-ops/map-data/goit_map_latest.geojson',
  ggit: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-data-ops/map-data/ggit_map_latest.geojson',
  oogps: 'https://zenodo.org/api/records/18350974/files/OOGPs_v1.0.0.zip/content',
};

export const CACHE = path.resolve('.cache/gem');
export const log = makeLog('gem');

/** Download into .cache/gem (the GEM feeds are 4–70 MB each): GEM rebuilds them daily and renames and splits units,
 * which the national sources' matching follows. If the download fails the old copy is used, whatever its age. */
export async function download(name, url, days = 7) {
  const p = path.join(CACHE, name);
  await savedCopy(p, days, () => {
    log('downloading', name);
    // Zenodo rejects Node's default user agent; a curl-like UA is accepted
    return getBuffer(url, { 'User-Agent': 'curl/8.4.0' });
  }, log, { fallback: Infinity });
  return p;
}

const jsonCache = new Map();

export const loadJson = async (name, url) => {
  if (!jsonCache.has(name)) jsonCache.set(name, JSON.parse(withoutEditorsMarks(readFileSync(await download(name, url), 'utf8'))));
  return jsonCache.get(name);
};

/** Extracts the first zip entry whose name matches – enough for the OOGPs archive. */
export function unzip(buf, match) {
  for (const [name, read] of zipEntries(buf)) if (match.test(name)) return read();
  throw new Error(`zip entry ${match} not found`);
}

/** An error's message with its cause – fetch() only says "fetch failed", the cause says why (DNS, TLS, refused …). */
export const why = (e) => (e?.cause ? `${e.message}: ${[e.cause.code, e.cause.message].filter(Boolean).join(' ')}` : e?.message ?? String(e));

/** All GOGET units (outlines + points), downloaded once into .cache/gem – for national sources that
 * borrow GEM's ownership data (fetch-ens.mjs). */
export async function gemUnits() {
  const [areas, points] = await Promise.all([loadJson('goget_areas_latest.geojson', URLS.gogetAreas), loadJson('goget_map_latest.geojson', URLS.gogetPoints)]);
  return [...areas.features, ...points.features];
}
