/**
 * CO₂ storage of the North Sea countries: the regulators' records → map features with one of three stages.
 *   Storing    CO₂ is being injected: monthly figures, or a line in scripts/storageSites.mjs
 *   Permitted  the regulator has granted a storage permit
 *   Exploring  a licence to look for storage
 * Pure functions (tests in scripts/storage.test.mjs); scripts/fetch-storage.mjs downloads and writes.
 */
import { feature, iso, labelPoint, monthIndex, num, slug } from './lib.mjs';
import { niceName } from '../shared/names.ts';
import { HAND_SITES, LICENCES } from './storageSites.mjs';

/** A country's areas may shrink to this fraction of the published ones before its new data is rejected. */
const MIN_RATIO = 0.7;

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** without the empty ones; coordinates and list entries as they are */
const clean = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v != null && v !== ''));

/** One area. What the hand-kept list knows about the licence is added; its source is a link for us, not for the reader. */
function area(region, geometry, p) {
  const { name, pipeline, operator, partners } = LICENCES[p.licence] ?? {};
  return feature(geometry, clean({
    id: `${region}-storage-${slug(p.key ?? p.licence)}`,
    kind: 'storage',
    ...p,
    key: null,
    name: p.site ?? name ?? p.name ?? p.licence,
    site: null,
    operator: p.operator ?? operator,
    partners: p.partners ?? partners,
    pipeline,
    at: labelPoint(geometry).map((v) => Math.round(v * 1e4) / 1e4),
  }));
}

/** Monthly tonnes per licence: {months: {from, t}, stored, since, wells}. A month without a row stays null. */
export function injectionByLicence(rows) {
  const by = new Map();
  for (const r of rows) {
    const t = num(r.csdVolumeInjectedMonth);
    if (t == null || !Number.isFinite(t)) continue;
    const e = by.get(r.cslLicenceName) ?? { months: new Map(), wells: new Set() };
    const m = monthIndex(r.csdYear, r.csdMonth);
    e.months.set(m, (e.months.get(m) ?? 0) + t);
    if (t > 0 && r.wlbWellboreName) e.wells.add(r.wlbWellboreName);
    by.set(r.cslLicenceName, e);
  }
  const label = (m) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
  return new Map([...by].map(([licence, { months, wells }]) => {
    const first = Math.min(...months.keys()), last = Math.max(...months.keys());
    const t = Array.from({ length: last - first + 1 }, (_, i) => (months.has(first + i) ? Math.round(months.get(first + i)) : null));
    const started = [...months].filter(([, v]) => v > 0).map(([m]) => m);
    return [licence, {
      months: { from: label(first), t },
      stored: Math.round([...months.values()].reduce((a, b) => a + b, 0)),
      since: started.length ? label(Math.min(...started)) : null,
      wells: [...wells].sort(),
    }];
  }));
}

/** Sodir: storage licences (DataService layer 3300) and monthly injection (table 9001). */
export function norway(licences, injection, today = new Date().toISOString().slice(0, 10)) {
  const injected = injectionByLicence(injection);
  const features = [];
  for (const { geometry, properties: p } of licences) {
    const validTo = iso(p.baaDateValidTo);
    if (!geometry || p.baaActive !== 'Y' || (validTo && validTo < today)) continue;
    const figures = injected.get(p.baaName);
    const storing = figures?.stored > 0;
    features.push(area('no', geometry, {
      country: 'NO',
      stage: storing ? 'Storing' : /EXPLOITATION/i.test(p.baaKind) ? 'Permitted' : 'Exploring',
      licence: p.baaName,
      operator: text(p.cmpLongName),
      granted: iso(p.baaDateApproved ?? p.baaDateValidFrom),
      validTo,
      ...(storing ? { stored: figures.stored, since: figures.since, months: figures.months, well: figures.wells.join(', ') } : {}),
      url: p.baaFactPageUrl,
      credit: 'Norwegian Offshore Directorate',
    }));
  }
  return { features, problems: [] };
}

/** NSTA: carbon storage licences and the sites in them that have a storage permit. */
export function uk(licences, sites) {
  // "Net Zero North Sea Storage (NZNSS)", "EQUINOR NEW ENERGY LIMITED"
  const company = (v) => (text(v) ? niceName(text(v).replace(/\s*\([A-Z]+\)$/, '')) : null);
  const credit = 'North Sea Transition Authority';
  const features = [];
  for (const { geometry, properties: p } of licences) {
    if (!geometry || p.LICSTATUS !== 'Extant') continue;
    features.push(area('uk', geometry, {
      country: 'UK', stage: 'Exploring', licence: p.LICREF, operator: company(p.EXPLO_OPR),
      partners: [1, 2, 3, 4].map((i) => company(p[`PART_ORG_${i}`])).filter(Boolean).join(', '),
      granted: iso(p.LICSTARTDT), url: text(p.LICDOCURL) ?? text(p.PUBREGURL), credit,
    }));
  }
  for (const { geometry, properties: p } of sites) {
    if (!geometry || p.PMIT_APRV !== 'Y') continue;
    const site = niceName(p.STORENAME.replace(/\s+CS$/i, ''));
    features.push(area('uk', geometry, {
      key: site, site, country: 'UK', stage: 'Permitted', licence: p.LICREF, operator: company(p.STORE_OPR),
      granted: iso(p.PMIT_ST_DT), url: text(p.PMITDOCURL) ?? text(p.LICDOCURL), credit,
    }));
  }
  return { features, problems: [] };
}

/** NLOG: the licence areas for CO₂ in force. A storage permit is one area, an exploration licence several. */
export function netherlands(records) {
  const features = [];
  for (const { geometry, properties: p } of records) {
    if (!geometry || p.PRODUCT !== 'CO2' || p.STATUS !== 'EFFECTIVE' || !['STR', 'EXP'].includes(p.TYPE)) continue;
    const exploring = p.TYPE === 'EXP';
    features.push(area('eu', geometry, {
      country: 'NL', stage: exploring ? 'Exploring' : 'Permitted', licence: p.LICENCE_AREA_NAME,
      part: exploring && p.LICENCE_NAME !== p.LICENCE_AREA_NAME ? p.LICENCE_NAME : null,
      url: p.URL, credit: 'NLOG (TNO, Geological Survey of the Netherlands)',
    }));
  }
  return { features, problems: [] };
}

/** Danish Energy Agency: map files per licence, `files` = [{licence, shapes}]. The column names differ from file to file. */
export function denmark(files) {
  const features = [], problems = [];
  const byLicence = new Map();
  for (const { licence, shapes } of files) byLicence.set(licence, [...(byLicence.get(licence) ?? []), ...shapes]);
  for (const [licence, shapes] of byLicence) {
    const outlines = shapes.filter((s) => s.geometry);
    if (!outlines.length) { problems.push(`${licence} has no outline in its map file`); continue; }
    const p = outlines[0].properties;
    const field = (re) => text(Object.entries(p).find(([k, v]) => re.test(k) && typeof v === 'string' && v.trim())?.[1]);
    const share = (v) => v?.replace(/(\d)\s*%/g, '$1 %').replace(/\s+&\s+(?=\S+ \()/g, ', ') ?? null;
    const status = field(/^status$/i);
    if (status && !/^explor/i.test(status)) problems.push(`${licence} has the status "${status}", shown as Exploring`);
    const polygons = outlines.flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates));
    const f = area('dk', polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons }, {
      country: 'DK', stage: 'Exploring', licence,
      name: field(/^omr/i),
      operator: share(field(/^operat/i)),
      partners: share(field(/^(partner|deltager)/i)),
      url: 'https://ens.dk/en/supply-and-consumption/licenses-exploration-and-storage-co2-including-environmental-consultation',
      credit: 'Danish Energy Agency',
    });
    if (!f.properties.operator) problems.push(`${licence} has no readable holder: add it to scripts/storageSites.mjs`);
    features.push(f);
  }
  return { features, problems };
}

/** The sites that are only in the hand-kept list. */
export const handSites = (country) => HAND_SITES.filter((s) => !country || s.country === country)
  .map(({ source, ...s }) => feature({ type: 'Point', coordinates: s.at }, clean({ kind: 'storage', ...s, url: source })));

/**
 * The countries together. One that failed, has one id twice or suddenly has far fewer areas, keeps those of the last published
 * snapshot (`previous`: its features) and is listed in `problems`; when every country failed the build fails.
 * @param {Record<string, {features?: any[], problems?: string[], error?: Error}>} results by country
 */
export function combine(results, previous) {
  const features = [], problems = [], failed = [];
  for (const [country, r] of Object.entries(results)) {
    const old = previous.filter((f) => f.properties.country === country);
    const n = r.features?.length ?? 0;
    const ids = (r.features ?? []).map((f) => f.properties.id);
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    const why = r.error ? r.error.message
      : !n ? 'no areas'
        : twice ? `an area is listed twice: ${twice}`
        : old.length >= 5 && n < old.length * MIN_RATIO ? `areas fell from ${old.length} to ${n}` : null;
    if (why) {
      failed.push(`${country}: ${why}`);
      problems.push(`${country}: ${why} (${old.length ? 'keeps its last published areas' : 'nothing published before'})`);
      features.push(...old);
    } else {
      features.push(...r.features);
      problems.push(...r.problems.map((p) => `${country}: ${p}`));
    }
  }
  if (failed.length === Object.keys(results).length) throw new Error(`no country could be read – ${failed.join('; ')}`);
  return { features, problems };
}
