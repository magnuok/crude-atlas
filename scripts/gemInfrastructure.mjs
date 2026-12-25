/**
 * GEM's pipelines and the OOGPs platforms of a region – also for national sources without their own (fetch-anp.mjs, fetch-ens.mjs).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { distKm, feature, labelPoint, pointInGeometry, round, slug } from './lib.mjs';
import { GEM_REGIONS } from './gem-regions.mjs';
import { areaOf, nationalCountryNames } from './sources.mjs';
import { CACHE, download, loadJson, log, unzip, URLS } from './gemFeeds.mjs';
import { parseOwners, PIPE_MEDIUM, PIPE_PHASE, simplifyPipelineGeometry, splitCountries } from './gemText.mjs';

const GEM_REGION_OF = new Map(Object.entries(GEM_REGIONS).flatMap(([id, r]) => Object.keys(r.countries).map((c) => [c, id])));
/** Countries covered by an enabled national regulator source (scripts/sources.mjs) instead of GEM. */
export const NATIONAL_SOURCE_COUNTRIES = new Set(nationalCountryNames());

/**
 * Country tests for a region. `exclude` = countries owned by a national source: a unit shared with
 * one of them (e.g. a cross-border field) belongs to that snapshot.
 */
export function matchers(REGION, exclude = NATIONAL_SOURCE_COUNTRIES) {
  const countryNames = Object.keys(REGION.countries);
  const inRegion = (...vals) => vals.some((v) => splitCountries(v).some((c) => countryNames.includes(c)));
  const acceptedInRegion = (...vals) => inRegion(...vals) && !vals.some((v) => splitCountries(v).some((c) => exclude.has(c)));
  const regionCountry = (...vals) => vals.flatMap(splitCountries).find((c) => countryNames.includes(c)) ?? null;
  return { countryNames, acceptedInRegion, regionCountry };
}

/**
 * The one GEM region that shows a pipeline crossing regions: its start country's, else the first listed country's
 * with a region. null for pipelines touching a country with a national source – those follow the national
 * sources' own rule (matchers' `exclude`).
 */
export function pipelineOwner(p) {
  const countries = [p.StartCountryOrArea, p.CountriesOrAreas, p.EndCountryOrArea].flatMap(splitCountries);
  if (countries.some((c) => NATIONAL_SOURCE_COUNTRIES.has(c))) return null;
  return countries.map((c) => GEM_REGION_OF.get(c)).find(Boolean) ?? null;
}

/**
 * GEM oil (GOIT) and gas (GGIT) pipelines touching a region. Exported for national sources that
 * have no pipeline data of their own (fetch-anp.mjs) – they pass `exclude` without their own country.
 */
export async function gemPipelines(REGION, { exclude = NATIONAL_SOURCE_COUNTRIES } = {}) {
  const { acceptedInRegion, regionCountry } = matchers(REGION, exclude);
  const pplFeatures = [];
  const seenPipe = new Map();
  for (const [name, url] of [['goit_map_latest.geojson', URLS.goit], ['ggit_map_latest.geojson', URLS.ggit]]) {
    const j = await loadJson(name, url);
    const vocab = { Fuel: new Set(), Status: new Set() };
    for (const f of j.features) {
      const p = f.properties;
      if (!f.geometry || !acceptedInRegion(p.CountriesOrAreas, p.StartCountryOrArea, p.EndCountryOrArea)) continue;
      // a pipeline between two GEM regions is shown once, by the region that owns it
      const owner = pipelineOwner(p);
      if (owner && owner !== REGION.id) continue;
      vocab.Fuel.add(p.Fuel);
      vocab.Status.add(p.Status);
      let id = slug(`${p.PipelineName ?? ''} ${p.SegmentName ?? ''}`) || slug(p.ProjectID ?? '');
      const n = (seenPipe.get(id) ?? 0) + 1;
      seenPipe.set(id, n);
      if (n > 1) id += `-${n}`;
      const dim = p.Diameter ? (/mm/i.test(p.DiameterUnits ?? '') ? round(Number(p.Diameter) / 25.4, 0) : round(Number(p.Diameter), 0)) : null;
      const owners = parseOwners(p.Owner);
      const geometry = REGION.simplify ? simplifyPipelineGeometry(f.geometry) : f.geometry;
      pplFeatures.push(
        feature(geometry, {
          id: `${REGION.id}-pipeline-${id}`,
          kind: 'pipeline',
          country: REGION.countries[regionCountry(p.CountriesOrAreas, p.StartCountryOrArea, p.EndCountryOrArea)] ?? REGION.id.toUpperCase(),
          name: [p.PipelineName, p.SegmentName].filter(Boolean).join(' – '),
          label: dim && dim >= 24 ? p.PipelineName : null,
          medium: PIPE_MEDIUM(p.Fuel),
          phase: PIPE_PHASE(p.Status),
          rawStatus: p.Status || null,
          from: p.StartLocation || null,
          to: p.EndLocation || null,
          dimension: dim || null,
          lengthKm: Number(p.LengthKnownKm || p.LengthMergedKm || p.LengthEstimateKm) || null,
          capacity: p.Capacity ? `${p.Capacity} ${p.CapacityUnits ?? ''}`.trim() : null,
          operator: owners[0]?.company ?? null,
          owner: owners.length > 1 ? owners.map((o) => (o.share ? `${o.company} ${o.share} %` : o.company)).join(', ') : null,
          startYear: Number(p.StartYear1) || null,
          url: p.Wiki || null,
        }),
      );
    }
    log(`${name}: Fuel=${[...vocab.Fuel]} Status=${[...vocab.Status]}`);
  }
  log(`pipelines: ${pplFeatures.length}`);
  return pplFeatures;
}

/** OOGPs satellite-detected offshore platforms in a region, linked to the nearest field. */
export async function gemPlatforms(REGION, fieldFeatures) {
  const countryNames = Object.keys(REGION.countries);
  const zip = readFileSync(await download('OOGPs_v1.0.0.zip', URLS.oogps, Infinity));
  const gpkgPath = path.join(CACHE, 'OOGPs_2023.gpkg');
  if (!existsSync(gpkgPath)) writeFileSync(gpkgPath, unzip(zip, /2023.*\.gpkg$/));
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(gpkgPath, { readOnly: true });
  const rows = /** @type {any[]} */ (db.prepare('SELECT fid, Latitude, Longitude, Country, EEZ, Installation_date, Removal_date, Flaring_status FROM platforms').all());
  const platforms = rows
    .filter((r) => countryNames.includes(r.Country))
    // offshore platforms in a national area source (BOEM Gulf) come from that source, with names
    .filter((r) => { const a = areaOf(r.Country, r.Longitude, r.Latitude, true); return !a || a.id === REGION.id; });
  db.close();
  const fieldCentres = fieldFeatures.map((f) => ({ f, c: labelPoint(f.geometry) }));
  const hostField = (pt) => {
    const inside = fieldFeatures.find((f) => f.geometry.type !== 'Point' && pointInGeometry(pt, f.geometry));
    if (inside) return inside;
    let best = null, bestD = 15;
    for (const { f, c } of fieldCentres) {
      const d = distKm(pt, c);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  };
  const fclFeatures = platforms.map((r) => {
    const pt = [r.Longitude, r.Latitude];
    const host = hostField(pt);
    const cc = REGION.countries[r.Country];
    return feature({ type: 'Point', coordinates: pt }, {
      id: `${REGION.id}-facility-oogp-${r.fid}`,
      kind: 'facility',
      country: cc,
      name: `Platform ${cc}-${r.fid}`,
      type: 'OFFSHORE PLATFORM (SATELLITE-DETECTED)',
      category: 'fixed',
      phase: r.Removal_date ? 'REMOVED' : 'IN SERVICE',
      active: !r.Removal_date,
      surface: true,
      processing: false,
      belongsTo: host?.properties.name ?? null,
      belongsToKind: host ? 'FIELD' : null,
      belongsToNpdid: host?.properties.npdid ?? null,
      operator: host?.properties.operator ?? null,
      startup: r.Installation_date ? String(r.Installation_date).slice(0, 10) : null,
      removed: r.Removal_date ? String(r.Removal_date).slice(0, 10) : null,
      flaring: r.Flaring_status ? 'Yes (VIIRS night-time detections)' : 'No',
      nation: r.Country,
      eez: r.EEZ,
      url: 'https://doi.org/10.5281/zenodo.18350974',
    });
  });
  log(`facilities: ${fclFeatures.length} platforms (${fclFeatures.filter((f) => f.properties.belongsTo).length} linked to a field)`);
  return fclFeatures;
}
