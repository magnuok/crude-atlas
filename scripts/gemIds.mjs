#!/usr/bin/env node
/**
 * Field ids of the GEM regions. An id is the unit's name (links and scripts/overlaps.mjs use it), and GEM renames
 * units now and then – a curated rule would then silently stop working. So the fields named in overlaps.mjs, gemPlaces.mjs, fieldFigures.mjs, eiti.mjs
 * and data-check-baseline.json are pinned to GEM's own unit id (ProjectID, which stays) in scripts/data/gem-ids.json:
 * such a unit keeps its field id whatever it is called.
 *
 * After adding fields to one of them: npm run data:gem-ids (needs built data and GEM's feeds in
 * .cache, i.e. a data build) – or, with files from elsewhere:
 *   node scripts/gemIds.mjs --data <folder with tiles/lookup> --feeds <a.geojson>,<b.geojson>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GEM_REGIONS } from './gem-regions.mjs';
import { slug } from './lib.mjs';
import { FIELDS as EITI_FIELDS } from './eiti.mjs';
import { PUBLISHED, WRONG } from './fieldFigures.mjs';
import { KEPT, PLACES } from './gemPlaces.mjs';
import { OVERLAPS } from './overlaps.mjs';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'gem-ids.json');

/** GEM unit id → field id without its region ("daqing"). */
export const gemPins = () => JSON.parse(readFileSync(FILE, 'utf8'));

/** "me-field-north-field-east" → "north-field-east" */
export const withoutRegion = (id) => id.slice(id.indexOf('-field-') + 7);

/** Every field id the curated rules name. */
export const curatedIds = (baseline) => new Set([
  ...OVERLAPS.flatMap((o) => [o.part, o.of]),
  ...(baseline.distinct ?? []).flat(),
  ...Object.entries(baseline.separate ?? {}).flatMap(([id, s]) => [id, ...s.fields]),
  ...Object.keys(PLACES),
  ...Object.keys(KEPT),
  ...Object.keys(PUBLISHED),
  ...Object.keys(WRONG),
  ...Object.values(EITI_FIELDS).flatMap((f) => Object.values(f)),
]);

/**
 * (GEM unit id, name) → the field's id, for the units of one region in the feed's order. `unitIds`: all of them, so
 * that no other unit takes the id of a pinned one.
 */
export function idAllocator(unitIds, pins = gemPins()) {
  const taken = new Map(unitIds.filter((u) => pins[u]).map((u) => [pins[u], 1]));
  return (unitId, name) => {
    if (pins[unitId]) return pins[unitId];
    let id = slug(name) || slug(unitId);
    const n = (taken.get(id) ?? 0) + 1;
    taken.set(id, n);
    if (n > 1) id += `-${slug(unitId || String(n))}`;
    return id;
  };
}

/** Pins for the curated ids: `records` (lookup records: id, npdid, url) and GEM's `units` meet at the wiki page. */
export function pinsFor(curated, records, units) {
  const byId = new Map(records.map((r) => [r.id, r]));
  const unitOf = new Map(units.filter((u) => u.Wiki && u.ProjectID).map((u) => [u.Wiki, u.ProjectID]));
  const pins = {}, missing = [];
  for (const id of [...curated].sort()) {
    const r = byId.get(id), unit = r && unitOf.get(r.url);
    if (unit) pins[unit] = r.npdid;
    else missing.push(id);
  }
  return { pins, missing };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const opt = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
  const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const data = path.resolve(opt('--data', 'public/data'));
  const feeds = opt('--feeds', '.cache/gem/goget_areas_latest.geojson,.cache/gem/goget_map_latest.geojson').split(',');
  const records = Object.keys(GEM_REGIONS).map((r) => path.join(data, 'tiles/lookup', `${r}.json`)).filter((p) => existsSync(p)).flatMap(readJson).map((x) => x.p).filter((p) => p.kind === 'field');
  const curated = [...curatedIds(readJson(new URL('./data-check-baseline.json', import.meta.url)))].filter((id) => GEM_REGIONS[id.split('-field-')[0]]);
  const { pins, missing } = pinsFor(curated, records, feeds.flatMap((f) => readJson(f).features.map((x) => x.properties)));
  // a unit that is not in today's data keeps the pin it has
  const wanted = new Set(missing.map(withoutRegion));
  for (const [unit, id] of Object.entries(existsSync(FILE) ? gemPins() : {})) if (wanted.has(id)) pins[unit] ??= id;
  writeFileSync(FILE, `${JSON.stringify(Object.fromEntries(Object.entries(pins).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`);
  console.log(`[gem-ids] ${Object.keys(pins).length} fields pinned${missing.length ? `; not in the data: ${missing.join(', ')}` : ''}`);
}
