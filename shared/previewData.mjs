/**
 * What a shared link points at, read from the published data: the words of its link preview (previewCore.mjs) and
 * where it is (for the picture, ogCore.mjs). Used by both Pages Functions – functions/index.js (the tags) and
 * functions/share-image.js (the picture). `getText(url, ttl)` fetches a data file (through Cloudflare's cache).
 */
import {
  describeBasin, describeCompany, describeCountry, describeFeature, describeVessel, findLookupRecord, findSearchRow,
} from './previewCore.mjs';
import { iso3Of } from './iso3166.mjs';
import { currentCompany, groupOf } from './companyGroups.ts';

export const DEFAULT_DATA = 'https://data.crudeatlas.app';

/** The data's root and the folder of the current version. */
export async function dataBase(dataUrl, getText) {
  const root = (dataUrl || DEFAULT_DATA).replace(/\/$/, '');
  const cur = JSON.parse(await getText(`${root}/current.json`, 300));
  return { root, base: `${root}/${cur.base}`, version: cur.version ?? cur.base };
}

const vessels = async (root, getText) => JSON.parse(await getText(`${root}/live/ais/vessels.json`, 900));
const vesselVersion = (version, file) => `${version}-${file.generatedAt ?? ''}`;

/** What the preview of a target is made from: the data version – for a tanker also when the positions were read. */
export async function versionOf(target, { dataUrl, getText }) {
  const { root, version } = await dataBase(dataUrl, getText);
  return target.kind === 'vessel' ? vesselVersion(version, await vessels(root, getText)) : version;
}

/**
 * A company's fields with their equity production and position, and the box around the fields that make up
 * `share` of it – Equinor is the Norwegian shelf, not the world from Brazil to Azerbaijan.
 */
export function companyFields(files, id, searchText) {
  const byField = new Map();
  for (const file of files) for (const c of file?.companies ?? []) {
    if (groupOf(c.name).id !== id) continue;
    for (const f of c.fields ?? []) {
      const eq = (Number(f.oe12) || 0) * ((Number(f.share) || 0) / 100);
      const prev = byField.get(f.id);
      byField.set(f.id, { id: f.id, hc: f.hc, eq: (prev?.eq ?? 0) + eq });
    }
  }
  const fields = [];
  for (const f of byField.values()) {
    const b = asBbox(findSearchRow(searchText, f.id)?.[4]);
    if (b) fields.push({ ...f, lon: (b[0] + b[2]) / 2, lat: (b[1] + b[3]) / 2 });
  }
  fields.sort((a, b) => b.eq - a.eq);
  return fields;
}

/**
 * The frame of a company picture: its largest field and the fields within `km` of it – the heart of the company,
 * at a scale where the bubbles mean something – at least 4° × 2.5°.
 */
export function coreBbox(fields, km = 1000) {
  const top = fields.find((f) => f.eq > 0) ?? fields[0];
  if (!top) return null;
  const rad = Math.PI / 180;
  const dist = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(a.lat * rad) * Math.sin(b.lat * rad) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((a.lon - b.lon) * rad)));
  let w = top.lon, s = top.lat, e = top.lon, n = top.lat;
  for (const f of fields) {
    if (!(f.eq > 0) || dist(top, f) > km) continue;
    w = Math.min(w, f.lon); e = Math.max(e, f.lon); s = Math.min(s, f.lat); n = Math.max(n, f.lat);
  }
  const cx = (w + e) / 2, cy = (s + n) / 2;
  const hw = Math.max((e - w) / 2, 2), hh = Math.max((n - s) / 2, 1.25);
  return [cx - hw, cy - hh, cx + hw, cy + hh];
}

const asBbox = (b) => (b?.length === 2 ? [b[0], b[1], b[0], b[1]] : b?.length === 4 ? b : null);

/**
 * { d: { title, description, card }, geo } or null when the data does not know it. `geo` is where it is:
 * { bbox, id?, hc?, country? (ISO3 outline to draw), vessel?, companyFields? (only `withFields`: for the picture) }.
 */
export async function resolveTarget(target, { dataUrl, getText, withFields = false }) {
  const { root, base, version } = await dataBase(dataUrl, getText);
  if (target.kind === 'country' || target.kind === 'report') {
    const d = describeCountry(target.country, target.kind === 'report');
    return { d, version, geo: { country: iso3Of(target.country), countryCode: target.country, base } };
  }
  if (target.kind === 'vessel') {
    const file = await vessels(root, getText);
    const v = file.vessels?.find((x) => x.m === target.mmsi);
    return { d: describeVessel(v, target.mmsi), version: vesselVersion(version, file), geo: v ? { bbox: [v.lon, v.lat, v.lon, v.lat], vessel: v, zoom: 8, base } : null };
  }
  if (target.kind === 'basin') {
    const file = JSON.parse(await getText(`${base}/tiles/lookup/basins.json`));
    const b = file.basins?.find((x) => x.id === target.id);
    return b ? { d: describeBasin(b), version, geo: { bbox: b.bbox ?? [b.lon, b.lat, b.lon, b.lat], base } } : null;
  }
  // fields, discoveries, licences and companies are in the small index, facilities, pipelines and the rest in the large one
  let row = null;
  let main = '';
  for (const name of ['search', 'search-more']) {
    const text = await getText(`${base}/tiles/lookup/${name}.json`);
    if (name === 'search') main = text;
    row = findSearchRow(text, target.id);
    if (row) break;
  }
  if (!row && target.kind === 'company') {
    // an old link: the company it is part of now
    target = { ...target, id: currentCompany(target.id).id };
    row = findSearchRow(main, target.id);
  }
  if (!row) return null;
  if (target.kind === 'company') {
    if (row[2] !== 'company') return null;
    const d = describeCompany(row);
    if (!withFields) return { d, version, geo: { bbox: asBbox(row[4]), base } };
    // the picture: the company's fields, from the companies files of its regions
    const regions = String(row[3]).split(',').filter(Boolean);
    const files = await Promise.all(regions.map((r) => getText(`${base}/${r}/companies.json`).then(JSON.parse).catch(() => null)));
    const fields = companyFields(files, target.id, main);
    return { d, version, geo: { bbox: coreBbox(fields) ?? asBbox(row[4]), companyFields: fields, base } };
  }
  if (row[2] === 'company') return null;
  let props = null;
  try {
    props = findLookupRecord(await getText(`${base}/tiles/lookup/${row[3]}.json`), target.id)?.p ?? null;
  } catch {
    /* the search row alone is enough */
  }
  const kind = props?.kind ?? row[2];
  return {
    d: describeFeature(row, props),
    version,
    geo: { bbox: asBbox(row[4]), id: target.id, kind, hc: props?.hc, category: props?.category, medium: props?.medium, base },
  };
}
