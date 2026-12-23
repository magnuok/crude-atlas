#!/usr/bin/env node
/**
 * Builds a region snapshot from *global* open datasets, for parts of the world where no
 * national regulator publishes field-level open data. Writes the same
 * normalised files as scripts/fetch-sodir.mjs / fetch-nsta.mjs to public/data/<region>/.
 *
 * Sources
 *   - Global Energy Monitor (CC BY 4.0, https://globalenergymonitor.org/)
 *       GOGET  Global Oil & Gas Extraction Tracker – fields/units with owners, operator and the latest
 *              annual production estimate (oil: million bbl/y, gas: million m³/y)
 *       GOIT   Global Oil Infrastructure Tracker – oil/NGL pipelines
 *       GGIT   Global Gas Infrastructure Tracker – gas pipelines
 *     fetched as the GeoJSON feeds GEM's own maps use (github.com/GlobalEnergyMonitor).
 *   - OOGPs – Offshore Oil and Gas Platforms detected from Sentinel imagery 2017–2023
 *     (Zenodo 10.5281/zenodo.18350974, CC BY 4.0). Positions only – no names or operators.
 *   - Canada only: the Alberta Energy Regulator's oil sands reports (scripts/aer.mjs) – the mines GEM lacks are
 *     added and GEM's in-situ units get the reported monthly bitumen production instead of the estimate.
 *   - Colombia only (region "sa"): the ANH's monthly production per field (scripts/anh.mjs) replaces GEM's estimates
 *     of the units it can be matched to.
 *   - Texas only (region "us"): the Railroad Commission of Texas' monthly production per lease (scripts/rrc.mjs)
 *     replaces GEM's estimates of its Texas units (field × operator, and the Spraberry, Barnett and Eagleford plays).
 *   - British Columbia only (region "ca"): the BC Energy Regulator's monthly production per field area
 *     (scripts/bcer.mjs) is added – GEM has no units there.
 *   - Trinidad and Tobago only (region "sa"): the MEEI's monthly oil and gas production per company (scripts/meei.mjs)
 *   - Alberta and Saskatchewan (region "ca"): Petrinex's monthly production per battery, in GEM's field outlines, and the
 *     oil sands schemes GEM has no unit for (scripts/petrinex.mjs)
 *   - Angola only (region "af"): the country's production today spread over its blocks as the EITI reports them (scripts/eiti.mjs)
 *     replaces GEM's estimates, each company's volume spread over the units it operates.
 *   - Mexico only (region "mx"): SENER's monthly production per well (scripts/sener.mjs, CSVs uploaded by hand to
 *     inputs/mx/) replaces GEM's estimates of the units its fields can be matched to.
 *   - North Dakota and New Mexico (region "us"): monthly production per well from the North Dakota DMR (scripts/ndic.mjs)
 *     and the New Mexico OCD via GO-TECH (scripts/gotech.mjs) replaces GEM's estimates of the field × operator units
 *     (scripts/statewells.mjs); the wells no unit takes are added per field or pool.
 *
 * Caveats baked into the output (also written to summary.note / field note):
 *   - production is ONE annual estimate per field (reference year varies), spread evenly over
 *     12 months so the app's charts and "last 12 months" figures work; it is not a time series
 *   - no wellbores or licences; reserves only where GEM's GOGET workbook has them (scripts/gogetReserves.mjs),
 *     in the class and year of the source GEM cites – shown per field, never summed
 *
 * Usage: node scripts/fetch-gem.mjs <region> | all   (regions: see scripts/gem-regions.mjs; `npm run fetch:gem` builds all)
 *
 * The world outside Norway and the UK is split into GEM-backed regions by country so that each
 * snapshot stays small enough to load as plain GeoJSON. Every GEM country must belong to exactly
 * one region; the script warns about countries that are not assigned (new in the GEM feed).
 * Importable: scripts/build.mjs calls build([regionId]) with DATA_OUT pointing at its staging dir.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  areaKm2, buildCompanies, compactProduction, dataDir, distKm, fc, fetchRetry, feature, fieldPoints, isMain, labelPoint, makeLog, pointInGeometry, round, slug, titleCase, writer,
} from './lib.mjs';
import { zipEntries } from './xlsx.mjs';
import { GEM_REGIONS } from './gem-regions.mjs';
import { areaOf, nationalCountryNames } from './sources.mjs';
import { idAllocator } from './gemIds.mjs';
import { fieldParts, overlapOf } from './overlaps.mjs';
import { aerFields, approvalOf, oilSands, operatorName } from './aer.mjs';
import { anhFields, anhProduction, operatorName as anhOperatorName } from './anh.mjs';
import { operatorName as rrcOperatorName, rrcFields, rrcProduction } from './rrc.mjs';
import { bcFields, bcProduction, LICENCE_URL as BCER_LICENCE_URL } from './bcer.mjs';
import { senerFields, senerProduction } from './sener.mjs';
import { meeiFields, meeiProduction } from './meei.mjs';
import { eitiFields, eitiProduction } from './eiti.mjs';
import { petrinexFields, petrinexProduction, TERMS_URL as PETRINEX_TERMS } from './petrinex.mjs';
import { wellFields } from './statewells.mjs';
import { ndicProduction, DISCLAIMER_URL as NDIC_DISCLAIMER } from './ndic.mjs';
import { gotechProduction, nmFieldKey } from './gotech.mjs';
import { alaskaGasNote, alaskaGasPlan } from './alaskaGas.mjs';
import { loadGogetReserves } from './gogetReserves.mjs';

export { GEM_REGIONS };
/** Countries covered by an enabled national regulator source (scripts/sources.mjs) instead of GEM. */
const NATIONAL_SOURCE_COUNTRIES = new Set(nationalCountryNames());

const URLS = {
  gogetAreas: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-interim-maps/main/trackers/ggit-goget/goget_areas_latest.geojson',
  gogetPoints: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-interim-maps/main/trackers/ggit-goget/goget_map_latest.geojson',
  goit: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-data-ops/map-data/goit_map_latest.geojson',
  ggit: 'https://raw.githubusercontent.com/GlobalEnergyMonitor/goit-ggit-data-ops/map-data/ggit_map_latest.geojson',
  oogps: 'https://zenodo.org/api/records/18350974/files/OOGPs_v1.0.0.zip/content',
};
const CACHE = path.resolve('.cache/gem');
const log = makeLog('gem');
const THIS_YEAR = new Date().getUTCFullYear();
const BBL_PER_SM3 = 6.2898;

/** Feeds in .cache/gem older than this are downloaded again: GEM rebuilds them daily and renames and splits units,
 * which the national sources' matching follows (the data refresh restores .cache from earlier runs). */
const MAX_AGE_DAYS = 7;
/** Download into .cache/gem (the GEM feeds are 25–70 MB each), again when older than MAX_AGE_DAYS – if that fails the
 * old copy is used. */
async function download(name, url) {
  mkdirSync(CACHE, { recursive: true });
  const p = path.join(CACHE, name);
  const ageDays = existsSync(p) ? (Date.now() - statSync(p).mtimeMs) / 864e5 : Infinity;
  if (ageDays > MAX_AGE_DAYS) {
    log('downloading', name, Number.isFinite(ageDays) ? `(cached copy ${Math.round(ageDays)} days old)` : '');
    try {
      // Zenodo rejects Node's default user agent; a curl-like UA is accepted
      const r = await fetchRetry(url, { headers: { 'User-Agent': 'curl/8.4.0' } });
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      writeFileSync(p, Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      if (!Number.isFinite(ageDays)) throw e;
      log(`WARNING ${name} not downloaded (${why(e)}) – using the cached copy, ${Math.round(ageDays)} days old`);
    }
  }
  return p;
}
const jsonCache = new Map();
const loadJson = async (name, url) => {
  if (!jsonCache.has(name)) jsonCache.set(name, JSON.parse(readFileSync(await download(name, url), 'utf8')));
  return jsonCache.get(name);
};

/** Extracts the first zip entry whose name matches – enough for the OOGPs archive. */
function unzip(buf, match) {
  for (const [name, read] of zipEntries(buf)) if (match.test(name)) return read();
  throw new Error(`zip entry ${match} not found`);
}

// ---- helpers ---------------------------------------------------------------

export const splitCountries = (s) => String(s ?? '').split(/;\s*|,\s*/).map((c) => c.trim()).filter(Boolean);
const ALL_GEM_COUNTRIES = new Set(Object.values(GEM_REGIONS).flatMap((r) => Object.keys(r.countries)));
const GEM_REGION_OF = new Map(Object.entries(GEM_REGIONS).flatMap(([id, r]) => Object.keys(r.countries).map((c) => [c, id])));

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

/** "Saudi Arabian Oil Co [100.0%]; TotalEnergies SE [30.0%]" → [{company, share}] */
export function parseOwners(s) {
  const out = [];
  for (const part of String(s ?? '').split(/;\s*/)) {
    const m = part.match(/^(.*?)\s*\[([\d.]+)%\]\s*$/);
    const company = (m ? m[1] : part).trim().replace(/^small shareholder\(s\)$/i, 'Other shareholders');
    if (!company) continue;
    out.push({ company, share: m ? round(Number(m[2]), 3) : null });
  }
  // shares are sometimes all 0 – then show owners without a share rather than nothing
  const withShare = out.filter((o) => o.share > 0);
  return withShare.length ? withShare : out.map((o) => ({ ...o, share: out.length === 1 ? 100 : null }));
}

/** "Saudi Arabian Oil Co" vs "Saudi Arabian Oil" / "ADNOC Offshore" vs "Abu Dhabi National Oil Company PJSC" */
const companyTokens = (s) =>
  String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !/^(co|ltd|plc|company|corp|corporation|sa|se|pjsc|saog|saoc|inc|llc|nv|bv|holdings?|group|limited|the)$/.test(w));
/** Use the owner's (parent) name as operator when GEM's operator string clearly refers to the same company. */
function matchOperator(operator, owners) {
  if (!operator) return owners[0]?.company ?? null;
  const t = companyTokens(operator);
  for (const o of owners) {
    const ot = companyTokens(o.company);
    const k = Math.min(2, t.length, ot.length);
    if (k && t.slice(0, k).join(' ') === ot.slice(0, k).join(' ')) return o.company;
  }
  return operator;
}

function simplifyPath(line, tolerance = 0.004) {
  if (line.length <= 2) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = 1;
  keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop();
    const [ax, ay] = line[start], [bx, by] = line[end];
    const dx = bx - ax, dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    let best = tolerance, bestIndex = -1;
    for (let i = start + 1; i < end; i++) {
      const [x, y] = line[i];
      const t = lengthSq ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSq)) : 0;
      const distance = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      if (distance > best) { best = distance; bestIndex = i; }
    }
    if (bestIndex >= 0) {
      keep[bestIndex] = 1;
      stack.push([start, bestIndex], [bestIndex, end]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

function simplifyPipelineGeometry(geometry) {
  if (geometry.type === 'LineString') return { ...geometry, coordinates: simplifyPath(geometry.coordinates) };
  if (geometry.type === 'MultiLineString') return { ...geometry, coordinates: geometry.coordinates.map((line) => simplifyPath(line)) };
  return geometry;
}

/** ~50 m tolerance: invisible at the zoom levels where GEM outlines are shown, but 2–3× smaller files. */
function simplifyFieldGeometry(geometry, tolerance = 0.0005) {
  const ring = (r) => {
    const s = simplifyPath(r, tolerance);
    return s.length >= 4 ? s : r;
  };
  if (geometry.type === 'Polygon') return { ...geometry, coordinates: geometry.coordinates.map(ring) };
  if (geometry.type === 'MultiPolygon') return { ...geometry, coordinates: geometry.coordinates.map((poly) => poly.map(ring)) };
  return geometry;
}

const DIRECTIONAL = /^(north|south|east|west|greater|upper|lower|central|new|big|little)$/i;
/** "Ahvaz-Asmari Oil Field (Khuzestan, Iran)" → "Ahvaz-Asmari"; keeps "North Field" */
export function fieldName(raw) {
  let n = String(raw ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  const stripped = n.replace(/\s+(oil|gas|condensate|oil and gas|gas and condensate|oil & gas)?\s*(field|project|development|complex|unit|cluster)s?$/i, '').trim();
  if (stripped.length >= 3 && !DIRECTIONAL.test(stripped) && stripped !== n) n = stripped;
  return n;
}

const hcOf = (fuel = '', oil = 0, gas = 0) => {
  const f = fuel.toLowerCase();
  if (/oil/.test(f) && /gas/.test(f)) return 'OIL/GAS';
  if (/condensate/.test(f)) return 'GAS/CONDENSATE';
  if (/oil/.test(f)) return 'OIL';
  if (/gas/.test(f)) return 'GAS';
  return oil > 0 && gas > 0 ? 'OIL/GAS' : oil > 0 ? 'OIL' : gas > 0 ? 'GAS' : null;
};
const PIPE_MEDIUM = (fuel = '') => (/gas/i.test(fuel) ? 'Gas' : /ngl|condensate/i.test(fuel) ? 'Condensate' : /oil|crude|petroleum/i.test(fuel) ? 'Oil' : fuel || null);
const PIPE_PHASE = (s = '') => {
  const t = s.toLowerCase();
  if (/operat/.test(t)) return 'IN SERVICE';
  if (/construct/.test(t)) return 'UNDER CONSTRUCTION';
  if (/propos|announc|pre-construct|permit/.test(t)) return 'FUTURE';
  if (/idle|mothball|shelved/.test(t)) return 'NOT IN USE';
  if (/retired|cancel|abandon|decommission/.test(t)) return 'DECOMMISSIONED';
  return s.toUpperCase() || null;
};

// ---------------------------------------------------------------------------

/**
 * Country tests for a region. `exclude` = countries owned by a national source: a unit shared with
 * one of them (e.g. a cross-border field) belongs to that snapshot.
 */
function matchers(REGION, exclude = NATIONAL_SOURCE_COUNTRIES) {
  const countryNames = Object.keys(REGION.countries);
  const inRegion = (...vals) => vals.some((v) => splitCountries(v).some((c) => countryNames.includes(c)));
  const acceptedInRegion = (...vals) => inRegion(...vals) && !vals.some((v) => splitCountries(v).some((c) => exclude.has(c)));
  const regionCountry = (...vals) => vals.flatMap(splitCountries).find((c) => countryNames.includes(c)) ?? null;
  return { countryNames, acceptedInRegion, regionCountry };
}

async function buildRegion(regionId) {
  const REGION = { id: regionId, ...GEM_REGIONS[regionId] };
  const OUT = dataDir(REGION.id);
  const write = writer(OUT);
  const { countryNames, acceptedInRegion, regionCountry } = matchers(REGION);
  const fieldGeometry = (g) => (REGION.simplify ? simplifyFieldGeometry(g) : g);
  log(`=== ${REGION.id}: ${REGION.name} (${countryNames.length} countries)`);

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  // ---- Fields (GOGET) ------------------------------------------------------
  const [areas, points] = await Promise.all([loadJson('goget_areas_latest.geojson', URLS.gogetAreas), loadJson('goget_map_latest.geojson', URLS.gogetPoints)]);
  const allUnits = [...areas.features, ...points.features].filter((f) => f.geometry);
  // units in a national area source (e.g. BOEM's federal offshore Gulf) belong to that snapshot
  const carvedOut = (f) => {
    // the area names the province GEM gives its units (e.g. "Newfoundland"); without one only federal
    // waters are carved out – Gulf fields in state waters stay with GEM
    const province = f.properties['StartState/Province'] ?? '';
    const [lon, lat] = labelPoint(f.geometry);
    return splitCountries(f.properties.CountriesOrAreas).some((c) => {
      const a = areaOf(c, lon, lat, true);
      return a && a.id !== REGION.id && (a.province ? province.includes(a.province) : /federal offshore/i.test(province));
    });
  };
  const units = allUnits.filter((f) => f.geometry && acceptedInRegion(f.properties.CountriesOrAreas) && !carvedOut(f));
  if (allUnits.some((f) => f.geometry && acceptedInRegion(f.properties.CountriesOrAreas) && carvedOut(f))) log(`left ${allUnits.filter((f) => f.geometry && acceptedInRegion(f.properties.CountriesOrAreas) && carvedOut(f)).length} offshore units to a national area source`);
  // Canada: the oil sands production reported to the AER replaces GEM's estimates
  const aer = REGION.id === 'ca' ? await canadaOilSands(units) : null;
  // Colombia: the production per field reported to the ANH replaces GEM's estimates
  const anh = countryNames.includes('Colombia') ? await colombiaProduction(units) : null;
  // Texas: the production per lease reported to the RRC replaces GEM's estimates
  const rrc = REGION.id === 'us' ? await texasProduction(units) : null;
  // British Columbia: GEM has no units there – the BCER's field areas are added below
  const bc = REGION.id === 'ca' ? await britishColumbia() : null;
  // Alberta and Saskatchewan: the production per battery reported to Petrinex replaces GEM's estimates
  const ptx = REGION.id === 'ca' ? await prairieProduction(units, aer) : null;
  // Mexico: the production per well reported to SENER replaces GEM's estimates
  const sener = countryNames.includes('Mexico') ? await mexicoProduction(units) : null;
  // Trinidad and Tobago: the production per company reported to the MEEI replaces GEM's estimates
  const meei = countryNames.includes('Trinidad and Tobago') ? await trinidadProduction(units) : null;
  // Angola: the country's production spread over its blocks in the EITI's proportions replaces GEM's estimates
  const eiti = countryNames.includes('Angola') ? await angolaProduction(units) : null;
  // North Dakota and New Mexico: the production per well reported to the state replaces GEM's estimates
  const st = REGION.id === 'us' ? await stateProduction(units) : null;
  // Venezuela: GEM's estimates from before the collapse scaled down to the EIA's production today
  const cal = eiaCalibration(units, countryNames);
  // Alaska: GEM's gas for the North Slope is gross – nearly all of it is pumped back
  const ak = REGION.id === 'us' ? northSlopeGas(units) : null;
  const gogetReserves = loadGogetReserves();
  const reservesSource = `Global Energy Monitor (GOGET${gogetReserves.release ? `, ${gogetReserves.release}` : ''})`;
  const reservesOf = (unitId) => (unitId && gogetReserves.units[unitId]) || null;
  let withReserves = 0;
  // the areas feed and the points feed are disjoint (points only for units without an outline), but be safe
  const seenProject = new Set();
  const nextId = idAllocator(units.map((f) => f.properties.ProjectID));
  const fieldFeatures = [];
  const fieldInfo = [];
  const prodById = new Map();
  const fieldDocs = [];
  const reportedIds = new Set(); // fields with a regulator's production (not GEM's estimate)
  let refYears = new Set();

  for (const f of units) {
    const p = f.properties;
    if (p.ProjectID && seenProject.has(p.ProjectID)) continue;
    seenProject.add(p.ProjectID);
    if (aer?.replaced.has(p)) continue; // an oil sands mine, added from the AER below

    const reported = aer?.insitu.get(p);
    const anhRep = anh?.reported.get(p);
    const rrcRep = rrc?.reported.get(p);
    const senerRep = sener?.reported.get(p);
    const meeiRep = meei?.reported.get(p);
    const eitiRep = eiti?.reported.get(p);
    const ptxRep = ptx?.reported.get(p);
    const stRep = st?.reported.get(p);
    if (reservesOf(p.ProjectID)) withReserves++;
    // ids follow GEM's names (overlaps.mjs and links use them); an AER scheme is shown under its own name
    const gemName = fieldName(p.PipelineName);
    const name = reported?.scheme.name || (anhRep?.name && titleCase(anhRep.name)) || gemName;
    const id = nextId(p.ProjectID, gemName);

    const oilYear = Number(p.ProdOilYear) || null, gasYear = Number(p.ProdGasYear) || null;
    const oilOk = p.ProdOil > 0 && oilYear && oilYear <= THIS_YEAR;
    const gasOk = p.ProdGas > 0 && gasYear && gasYear <= THIS_YEAR;
    let oilY = oilOk ? p.ProdOil / BBL_PER_SM3 : 0; // million bbl/y → MSm³/y
    let gasY = gasOk ? p.ProdGas / 1000 : 0; // million m³/y → GSm³/y
    let refYear = Math.max(oilOk ? oilYear : 0, gasOk ? gasYear : 0) || null;
    let monthly = [];
    if (reported) {
      // GEM has no gas for the in-situ units: bitumen only
      oilY = reported.last12;
      gasY = 0;
      refYear = oilY > 0 ? Number(reported.to.slice(0, 4)) : null;
      monthly = reported.monthly;
      if (refYear) refYears.add(refYear);
    } else if (anhRep || rrcRep || senerRep || meeiRep || eitiRep || ptxRep || stRep) {
      const rep = anhRep ?? rrcRep ?? senerRep ?? meeiRep ?? eitiRep ?? ptxRep ?? stRep;
      oilY = rep.oil12;
      gasY = rep.gas12;
      refYear = rep.last12 > 0 ? Number(rep.to.slice(0, 4)) : null;
      monthly = rep.monthly;
      if (refYear) refYears.add(refYear);
    } else if (refYear) {
      const c = calOf(cal, p);
      if (c && oilOk && oilYear < c.staleBefore) oilY *= c.factor;
      if (gasOk && ak?.keys.has(p)) gasY *= ak.factor;
      refYears.add(refYear);
      for (let m = 1; m <= 12; m++) monthly.push({ y: refYear, m, oil: oilY / 12, gas: gasY / 12, ngl: null, cond: null, oe: (oilY + gasY) / 12, water: null });
    }
    prodById.set(id, monthly);

    const owners = parseOwners(p.Parent || p.Owner);
    // the AER names the scheme's operator today; GEM's can be years old
    const operator = (reported && operatorName(reported.scheme.operator))
      || matchOperator((anhRep?.operator ? anhOperatorName(anhRep.operator) : rrcRep?.mode === 'unit' && rrcRep.operator ? rrcOperatorName(rrcRep.operator) : stRep?.operator ? rrcOperatorName(stRep.operator) : senerRep?.operator || p.Operator || '').trim(), owners);
    const anyRep = anhRep ?? rrcRep ?? senerRep ?? meeiRep ?? eitiRep ?? ptxRep ?? stRep;
    if (reported || anyRep) reportedIds.add(`${REGION.id}-field-${id}`);
    const stopped = !refYear && anyRep ? stoppedStatus(anyRep) : null;
    const status = refYear ? 'Producing' : stopped ? stopped : /operat/i.test(p.Status) ? 'Producing' : /mothball|idle/i.test(p.Status) ? 'Production suspended' : /decommission|abandon|retired/i.test(p.Status) ? 'Shut down' : 'Unknown';
    const hc = hcOf(p.FuelType, oilY, gasY);
    const country = regionCountry(p.CountriesOrAreas);
    const props = {
      id: `${REGION.id}-field-${id}`,
      npdid: id,
      kind: 'field',
      country: REGION.countries[country] ?? REGION.id.toUpperCase(),
      countryName: splitCountries(p.CountriesOrAreas).join(', '),
      name,
      fullName: p.PipelineName,
      status,
      rawStatus: p.Status && p.Status !== 'not found' ? p.Status : null,
      hc,
      area: p['StartState/Province'] || null,
      areaKm2: areaKm2(f.geometry),
      basin: p.Basin || null,
      operator,
      productionType: p.ProductionType || null,
      discoveryYear: Number(p.DiscoveryYear) || null,
      startYear: Number(p.StartYear1) || null,
      locationAccuracy: p.LocationAccuracy || null,
      oe12: round(oilY + gasY, 4),
      oil12: round(oilY, 4),
      gas12: round(gasY, 4),
      prodYear: refYear,
      remainingOe: null,
      recoverableOe: null,
      url: p.Wiki || null,
    };
    fieldFeatures.push(feature(fieldGeometry(f.geometry), props));
    fieldInfo.push({ ...props, licensees: owners.map((o) => ({ company: o.company, share: o.share ?? 0 })), monthly });

    fieldDocs.push({
      npdid: id,
      name,
      note: reported
        ? `Production is the crude bitumen reported to the Alberta Energy Regulator for in-situ scheme ${reported.scheme.approval} (${reported.scheme.name}, ${reported.scheme.operator}; AER ST53, monthly to ${reported.to}) – not an estimate.`
        : anhRep
        ? anhNote(anhRep)
        : rrcRep
        ? rrcNote(rrcRep)
        : senerRep
        ? senerNote(senerRep)
        : meeiRep
        ? meeiNote(meeiRep)
        : eitiRep
        ? eitiNote(eitiRep)
        : ptxRep
        ? petrinexNote(ptxRep)
        : stRep
        ? stateNote(stRep)
        : refYear
        ? `Production is Global Energy Monitor's latest annual estimate (oil ${oilOk ? oilYear : '–'}, gas ${gasOk ? gasYear : '–'}) shown as a flat monthly profile – not reported monthly data.${calNote(calOf(cal, p), oilOk ? oilYear : null)}${gasOk && ak?.keys.has(p) ? alaskaGasNote(ak, p.ProdGas / 1000) : ''}`
        : 'No production estimate available from Global Energy Monitor for this unit.',
      description: [],
      images: [],
      reserves: null,
      ...(reservesOf(p.ProjectID) && { reportedReserves: { source: reservesSource, items: reservesOf(p.ProjectID) } }),
      licensees: owners.map((o) => ({ company: o.company, share: o.share ?? 0, sdfi: null })),
      operators: operator ? [{ company: operator, from: null, to: null }] : [],
      statusHistory: p.Status && p.Status !== 'not found' ? [{ status: p.Status, from: null, to: null }] : [],
      investmentExpected: null,
      production: compactProduction(monthly),
    });
  }
  for (const m of aer?.mines ?? []) addMine(REGION, m, { fieldFeatures, fieldInfo, fieldDocs, refYears });
  for (const f of bc?.fields ?? []) addBcField(REGION, f, fieldGeometry, { fieldFeatures, fieldInfo, fieldDocs, refYears });
  for (const sc of ptx?.schemes ?? []) addOilSandsScheme(REGION, sc, { fieldFeatures, fieldInfo, fieldDocs, refYears });
  const standalone = new Set();
  for (const g of st?.groups ?? []) {
    const id = addStateGroup(REGION, g, { fieldFeatures, fieldInfo, fieldDocs, refYears });
    if (id) { standalone.add(id); reportedIds.add(id); }
  }
  markSubunits(fieldFeatures, fieldInfo, fieldDocs, standalone);
  if (st) rollUpParts(fieldFeatures, fieldInfo, fieldDocs, reportedIds);
  if (withReserves) log(`reserves from ${reservesSource} for ${withReserves} fields`);
  for (const doc of fieldDocs) await write(`fields/${doc.npdid}.json`, doc);
  log(`fields: ${fieldFeatures.length} (${fieldFeatures.filter((f) => f.properties.oe12 > 0).length} with production, reference years ${[...refYears].sort().join('/')})`);
  await write('fields.geojson', fc(fieldFeatures));
  await write('discoveries.geojson', fc([]));
  await write('fieldpoints.geojson', fieldPoints(fieldFeatures));

  const pplFeatures = await gemPipelines(REGION);
  await write('pipelines.geojson', fc(pplFeatures));
  const fclFeatures = await gemPlatforms(REGION, fieldFeatures);
  await write('facilities.geojson', fc(fclFeatures));
  await finishRegion(REGION, write, { fieldFeatures, fieldInfo, refYears, pplFeatures, fclFeatures, aer, anh, rrc, bc, sener, meei, eiti, ptx, st, cal });
}

/** Canada: what the AER's oil sands reports change in GEM's units (aerFields) – null when the AER cannot be read. */
async function canadaOilSands(units) {
  let plan;
  try {
    plan = aerFields(await oilSands({ log }), units.map((f) => f.properties));
  } catch (e) {
    log(`WARNING AER oil sands reports not read (${why(e)}) – Canada keeps GEM's estimates and has no oil sands mines`);
    return null;
  }
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`AER: ${plan.insitu.size} in-situ units with reported production (${kbd([...plan.insitu.values()].reduce((t, x) => t + x.last12, 0))} kb/d, to ${[...plan.insitu.values()][0]?.to}), ${plan.mines.length} mines (${kbd(plan.mines.reduce((t, m) => t + m.last12, 0))} kb/d, to ${plan.mines[0]?.to}) replacing ${plan.replaced.size} GEM units`);
  if (plan.unknownMines.length) log(`WARNING AER mines missing from MINES in aer.mjs, left out: ${plan.unknownMines.map((m) => `${m.facility} ${m.name}`).join(', ')}`);
  const left = plan.unmatched.filter((s) => s.kbd >= 0.5).sort((a, b) => b.kbd - a.kbd);
  if (left.length) log(`AER: ${left.length} in-situ schemes have no GEM unit (placed from Petrinex below, else left out) – ${Math.round(left.reduce((t, s) => t + s.kbd, 0))} kb/d: ${left.slice(0, 6).map((s) => `${s.name} ${s.approval} ${Math.round(s.kbd)}`).join(', ')}`);
  return plan;
}

/** Colombia: what the ANH's production per field changes in GEM's units (anhFields) – null when the ANH cannot be read. */
async function colombiaProduction(units) {
  const colombian = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Colombia')).map((f) => f.properties);
  let plan;
  try {
    plan = anhFields(await anhProduction({ log }), colombian);
  } catch (e) {
    log(`WARNING ANH production not read (${why(e)}) – Colombia keeps GEM's estimates`);
    return null;
  }
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`ANH: ${plan.reported.size} of ${colombian.length} Colombian units matched, to ${plan.to}: ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil, ${round(rep.reduce((t, r) => t + r.gas12, 0), 2)} bcm/y gas over the last 12 months`);
  const left = plan.unmatched.filter((u) => u.bpd >= 1 || u.mmcfd >= 0.5).sort((a, b) => b.bpd - a.bpd);
  if (left.length) log(`ANH: ${left.length} fields have no GEM unit (no location) and are left out – ${Math.round(left.reduce((t, u) => t + u.bpd, 0) / 1000)} kb/d oil, ${Math.round(left.reduce((t, u) => t + u.mmcfd, 0))} MMcf/d gas: ${left.slice(0, 8).map((u) => `${u.field} ${Math.round(u.bpd)}`).join(', ')}`);
  return plan;
}
const monthsBetween = (a, b) => (b.y - a.y) * 12 + b.m - a.m;
/**
 * A field a regulator no longer reports production for (`r`: { monthly, to }): suspended for up to three years,
 * then shut down; null when it reports none at all.
 */
function stoppedStatus(r) {
  const last = r.monthly.filter((x) => x.oe > 0).at(-1);
  if (!last) return null;
  const [y, m] = r.to.split('-').map(Number);
  return monthsBetween(last, { y, m }) <= 36 ? 'Production suspended' : 'Shut down';
}
function anhNote(r) {
  if (!r.rows.length) return 'The Agencia Nacional de Hidrocarburos reports this production under the fields and municipalities GEM also lists on their own – they carry it on the map, so it is not counted here as well.';
  const first = r.monthly.find((x) => x.oe > 0);
  const fields = [...new Set(r.rows.map((x) => titleCase(x.field)))].join(', ');
  return `Production is reported monthly to the Agencia Nacional de Hidrocarburos (ANH, "producción fiscalizada" of ${fields}${first ? `, from ${first.y}` : ''} to ${r.to}) – not an estimate. Gas is the fiscalised volume, including gas re-injected or used on site.`;
}

/** Texas: what the RRC's production per lease changes in GEM's Texas units (rrcFields) – null when the RRC cannot be read. */
async function texasProduction(units) {
  const texan = units.filter((f) => f.properties['StartState/Province'] === 'Texas').map((f) => f.properties);
  let plan;
  try {
    plan = rrcFields(await rrcProduction({ log }), texan);
  } catch (e) {
    log(`WARNING RRC production not read (${why(e)}) – Texas keeps GEM's estimates`);
    return null;
  }
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  const own = rep.filter((r) => r.mode === 'unit');
  log(`RRC: ${plan.reported.size} of ${texan.length} Texas units matched (dump ${plan.dump}, to ${plan.to}): operator units ${kbd(own.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(own.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y gas; ${rep.filter((r) => r.mode !== 'unit').map((r) => `${r.fields.length > 2 ? 'play' : r.fields[0]} (${r.mode}) ${kbd(r.oil12)} kb/d`).join(', ')}`);
  if (plan.unmatched.length) log(`RRC: ${plan.unmatched.length} Texas units keep GEM's estimate – ${plan.unmatched.slice(0, 8).map((u) => `${u.unit.PipelineName} (${u.why})`).join(', ')}`);
  log(`RRC: leases no GEM unit covers (no location) are left out – ${kbd(plan.left.oil12)} kb/d oil and condensate, ${plan.left.gas12} bcm/y gas`);
  return plan;
}
function rrcNote(r) {
  const first = r.monthly.find((x) => x.oe > 0);
  const what = r.mode === 'unit'
    ? `the leases ${r.operator ? rrcOperatorName(r.operator) : 'this operator'} operates in ${r.fields.map(titleCase).join(', ')}`
    : r.mode === 'all'
    ? `all ${r.operators} operators' leases in ${r.fields.map(titleCase).join(', ')} (the operator units in it are shown as its parts)`
    : `the leases in ${r.fields.length} Eagle Ford fields that none of the operator units shown here covers (${r.operators} operators)`;
  return `Production is reported monthly to the Railroad Commission of Texas (${what}${first ? `, from ${first.y}` : ''} to ${r.to}) – not an estimate. Oil includes condensate; gas is gas-well and casinghead gas as produced.`;
}

/** Mexico: what SENER's production per well changes in GEM's Mexican units (senerFields) – null without SENER's CSVs. */
async function mexicoProduction(units) {
  const mexican = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Mexico')).map((f) => f.properties);
  let plan;
  try {
    const prod = await senerProduction({ log });
    plan = { ...senerFields(prod.rows, mexican), files: prod.files };
  } catch (e) {
    log(`WARNING SENER production not read (${why(e)}) – Mexico keeps GEM's estimates`);
    return null;
  }
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`SENER: ${rep.filter((r) => r.rows.length).length} of ${mexican.length} Mexican units matched (${plan.files.length} CSVs, ${plan.months} months to ${plan.to}): ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(rep.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y gas`);
  const left = plan.unmatched.filter((u) => u.bpd >= 1 || u.mmcfd >= 0.1).sort((a, b) => b.bpd - a.bpd);
  if (left.length) log(`SENER: ${left.length} fields have no GEM unit (no location) and are left out – ${Math.round(left.reduce((t, u) => t + u.bpd, 0) / 1000)} kb/d oil and condensate, ${Math.round(left.reduce((t, u) => t + u.mmcfd, 0))} MMcf/d gas: ${left.slice(0, 8).map((u) => `${u.field} ${Math.round(u.bpd)}`).join(', ')}`);
  return plan;
}
function senerNote(r) {
  if (!r.rows.length && r.listed) return 'SENER reports this field once; its production is on the other unit Global Energy Monitor lists under the same name, so it is not counted here as well.';
  if (!r.rows.length) return `SENER reports no well under this field name (monthly production per well, to ${r.to}): its production, if any, is reported under a neighbouring field and counted there. Global Energy Monitor's annual estimate is not used, so it is not counted twice.`;
  const first = r.monthly.find((x) => x.oe > 0);
  const wells = new Set(r.rows.map((x) => x.well)).size;
  const scaled = r.months < 12 ? ` The annual figures scale the ${r.months} months SENER has published so far to a year.` : '';
  return `Production is reported monthly to the Secretaría de Energía (SENER) for ${wells} wells under ${r.contracts.join(', ')}${first ? `, from ${first.y}-${String(first.m).padStart(2, '0')}` : ''} to ${r.to} – not an estimate. Gas is associated and non-associated gas as produced.${scaled}`;
}

/** Trinidad and Tobago: what the MEEI's production per company changes in GEM's units (meeiFields) – null without the bulletins. */
async function trinidadProduction(units) {
  const tt = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Trinidad and Tobago')).map((f) => f.properties);
  const views = tt.map((p) => ({ p, name: fieldName(p.PipelineName), operator: p.Operator || p.Parent || '', hc: p.FuelType || '', oil: Number(p.ProdOil) || 0, gas: Number(p.ProdGas) || 0 }));
  let plan;
  try {
    const prod = await meeiProduction({ log });
    plan = { ...meeiFields(prod, views), files: prod.files };
  } catch (e) {
    log(`WARNING MEEI production not read (${why(e)}) – Trinidad and Tobago keeps GEM's estimates`);
    return null;
  }
  plan.reported = new Map([...plan.reported].map(([v, r]) => [v.p, r]));
  const rep = [...plan.reported.values()];
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`MEEI: ${rep.filter((r) => r.last12 > 0).length} of ${tt.length} units of Trinidad and Tobago get production (${plan.files.join(', ')}; ${plan.months} months to ${plan.to}): ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(rep.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y gas`);
  const left = plan.unmatched.filter((u) => u.bpd >= 1 || u.mmcfd >= 0.5).sort((a, b) => b.bpd + b.mmcfd * 172 - a.bpd - a.mmcfd * 172);
  if (left.length) log(`MEEI: companies without a GEM unit are left out – ${Math.round(left.reduce((t, u) => t + u.bpd, 0) / 1000)} kb/d oil, ${Math.round(left.reduce((t, u) => t + u.mmcfd, 0))} MMcf/d gas: ${left.slice(0, 10).map((u) => `${u.company} ${Math.round(u.bpd)} bbl/d ${Math.round(u.mmcfd)} MMcf/d`).join(', ')}`);
  return plan;
}
function meeiNote(r) {
  const scaled = r.months < 12 ? ` The annual figures scale the ${r.months} months published so far to a year.` : '';
  if (!r.companies.length) return `The Ministry of Energy and Energy Industries reports production per company, monthly to ${r.to}; none of it is attributed to this unit (no company reporting production operates it). Global Energy Monitor's estimate is not used, so the country's production is not counted twice.`;
  const pct = (v) => `${Math.round(v * 100)} %`;
  const parts = r.companies.map((c) => `${c.company}: ${[c.oilShare > 0 ? `${pct(c.oilShare)} of its oil` : '', c.gasShare > 0 ? `${pct(c.gasShare)} of its gas` : ''].filter(Boolean).join(', ')}`);
  return `Production is reported monthly per company to the Ministry of Energy and Energy Industries of Trinidad and Tobago (Consolidated Monthly Bulletins, to ${r.to}), not per field. This unit is given a share of its operator's reported volumes (${parts.join('; ')}), in proportion to Global Energy Monitor's estimates for the operator's fields (a field without one counts as the operator's average field) – the operator's total is the reported one, the split between its fields is an approximation.${scaled} Source: Ministry of Energy and Energy Industries, Trinidad and Tobago.`;
}

/** A country's production today from the EIA's countries.json (the published one, else the staged one): { oil: MSm³/y crude, gas: GSm³/y, year } or null. */
function eiaTotals(iso3) {
  for (const file of [path.resolve('public/data/countries.json'), dataDir('countries.json')]) {
    if (!existsSync(file)) continue;
    const c = JSON.parse(readFileSync(file, 'utf8')).countries?.find((x) => x.code === iso3);
    if (c?.crudeKbd > 0) return { oil: (c.crudeKbd * 1000 * 365) / BBL_PER_SM3 / 1e6, gas: c.gasBcm || 0, year: c.crudeYear, crudeKbd: c.crudeKbd, gasYear: c.gasYear };
  }
  return null;
}

/**
 * Countries whose GEM oil estimates are mostly from before a collapse in production, with no field data to replace
 * them: the estimates older than `staleBefore` are scaled down (never up) so that the country's fields add up to the
 * EIA's crude oil production today; newer estimates are kept. Gas is left as GEM has it.
 */
const EIA_CALIBRATED = {
  Venezuela: { iso3: 'VEN', staleBefore: 2019, why: 'from before the collapse of Venezuela\'s production after 2015' },
  Libya: { iso3: 'LBY', staleBefore: 2021, why: 'from before the end of Libya\'s outages of 2011–2020' },
  'South Sudan': { iso3: 'SSD', staleBefore: 2024, why: 'from before the 2013 war or the rupture of the export pipeline through Sudan in 2024' },
  Yemen: { iso3: 'YEM', staleBefore: 2015, why: 'from before the war that has stopped most of Yemen\'s production since 2015' },
};
/** An error's message with its cause – fetch() only says "fetch failed", the cause says why (DNS, TLS, refused …). */
const why = (e) => (e?.cause ? `${e.message}: ${[e.cause.code, e.cause.message].filter(Boolean).join(' ')}` : e?.message ?? String(e));
const calOf = (cal, p) => (cal && p.CountriesOrAreas ? cal.get(p.CountriesOrAreas) ?? null : null);
/** country → { factor, staleBefore, why, year, crudeKbd } for the EIA_CALIBRATED countries in the region (single-country units only). */
function eiaCalibration(units, countryNames) {
  const out = new Map();
  for (const [country, c] of Object.entries(EIA_CALIBRATED)) {
    if (!countryNames.includes(country)) continue;
    const eia = eiaTotals(c.iso3);
    if (!eia) { log(`WARNING ${country}: no EIA total – GEM's estimates kept`); continue; }
    let stale = 0, recent = 0;
    const seen = new Set();
    for (const { properties: p } of units) {
      if (p.CountriesOrAreas !== country || (p.ProjectID && seen.has(p.ProjectID))) continue;
      seen.add(p.ProjectID);
      const y = Number(p.ProdOilYear) || 0;
      if (!(p.ProdOil > 0) || !y || y > THIS_YEAR) continue;
      if (y < c.staleBefore) stale += p.ProdOil / BBL_PER_SM3; else recent += p.ProdOil / BBL_PER_SM3;
    }
    const factor = stale > 0 ? Math.min(1, Math.max(0, (eia.oil - recent) / stale)) : 1;
    const kbd = (v) => Math.round((v * 1e6 * BBL_PER_SM3) / 365 / 1000);
    log(`${country}: GEM oil estimates from before ${c.staleBefore} (${kbd(stale)} kb/d) scaled by ${round(factor, 3)} – with the newer ones (${kbd(recent)} kb/d) the fields add up to the EIA's ${Math.round(eia.crudeKbd)} kb/d crude (${eia.year})`);
    out.set(country, { ...c, factor: round(factor, 4), year: eia.year, crudeKbd: Math.round(eia.crudeKbd) });
  }
  return out.size ? out : null;
}
/** What to scale the gas of Alaska's North Slope by (alaskaGas.mjs), keyed by the units' properties; null when nothing. */
function northSlopeGas(units) {
  const seen = new Set();
  const list = [];
  for (const f of units) {
    const p = f.properties;
    if (!f.geometry || (p.ProjectID && seen.has(p.ProjectID))) continue;
    if (p.ProjectID) seen.add(p.ProjectID);
    const y = Number(p.ProdGasYear) || 0;
    if (!(p.ProdGas > 0) || !y || y > THIS_YEAR) continue;
    list.push({ key: p, lat: labelPoint(f.geometry)[1], gas: p.ProdGas / 1000 });
  }
  const plan = alaskaGasPlan(list);
  if (plan) log(`Alaska: the North Slope's gas (${round(plan.slope, 1)} bcm/y gross, ${plan.keys.size} fields) scaled by ${round(plan.factor, 3)} – with Cook Inlet (${round(plan.south, 1)} bcm) the state adds up to the EIA's marketed production`);
  else log('WARNING Alaska: no gas on the North Slope to scale – GEM\'s estimates kept');
  return plan;
}
function calNote(c, oilYear) {
  if (!c || !oilYear || oilYear >= c.staleBefore) return '';
  return ` The oil estimate is ${c.why} and is scaled by ${c.factor} here, so that the country's fields add up to its crude oil production in ${c.year} as the EIA reports it (${c.crudeKbd} kb/d) – the field's own figure today is not known; GEM's estimates from ${c.staleBefore} on are not scaled.`;
}

/** Angola: the country's production spread over its blocks as the EITI reports them (eitiFields) – null without the EITI database. */
async function angolaProduction(units) {
  const ao = units.filter((f) => splitCountries(f.properties.CountriesOrAreas).includes('Angola')).map((f) => f.properties);
  const views = ao.map((p) => {
    const oilYear = Number(p.ProdOilYear) || 0, gasYear = Number(p.ProdGasYear) || 0;
    return { p, name: p.PipelineName, owners: p.Owner || '', status: p.Status || '', oil: p.ProdOil > 0 && oilYear <= THIS_YEAR ? p.ProdOil / BBL_PER_SM3 : 0, gas: p.ProdGas > 0 && gasYear <= THIS_YEAR ? p.ProdGas / 1000 : 0 };
  });
  let plan;
  try {
    const prod = await eitiProduction('Angola', { log });
    if (!prod.year) throw new Error('no crude oil production in the EITI database');
    const totals = eiaTotals('AGO');
    if (!totals) log('EITI: no EIA total for Angola (countries.json) – the EITI year\'s volumes are used as they are');
    plan = eitiFields({ country: 'Angola', ...prod }, views, totals);
    plan.totals = totals;
  } catch (e) {
    log(`WARNING EITI production not read (${why(e)}) – Angola keeps GEM's estimates`);
    return null;
  }
  plan.reported = new Map([...plan.reported].map(([v, r]) => [v.p, r]));
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  const blocks = [...plan.blocks.values()];
  log(`EITI: ${plan.blocks.size} Angolan blocks (EITI ${plan.year}${plan.scaled ? `, scaled to the EIA's ${plan.totals.year}: oil ×${plan.factor.oil}, gas ×${plan.factor.gas}` : ''}) over ${[...plan.reported.values()].filter((r) => r.last12 > 0).length} of ${ao.length} units: ${kbd(blocks.reduce((t, b) => t + b.oil, 0))} kb/d oil, ${round(blocks.reduce((t, b) => t + b.gas, 0), 1)} bcm/y gas`);
  if (plan.unmatched.length) log(`EITI: blocks without a GEM unit are left out – ${plan.unmatched.map((b) => `${b.name} ${kbd(b.oil)} kb/d`).join(', ')}`);
  const kept = ao.filter((p) => !plan.reported.has(p) && (Number(p.ProdOil) > 0 || Number(p.ProdGas) > 0));
  if (kept.length) log(`EITI: ${kept.length} units outside the EITI's blocks keep GEM's estimates: ${kept.map((p) => fieldName(p.PipelineName)).join(', ')}`);
  return plan;
}
function eitiNote(r) {
  const level = r.scaled
    ? `Angola's crude oil and gas production in ${r.to.slice(0, 4)} (EIA) spread over the blocks in the proportions the EITI reports for ${r.eitiYear}`
    : `the production the EITI reports for the block in ${r.eitiYear}`;
  if (r.role === 'project') return `Production is ${level}. Block ${r.block} is carried by the producing fields Global Energy Monitor lists inside it, so the block as a whole is not counted again.`;
  if (r.role === 'idle') return `Production is ${level}; this unit of Block ${r.block} is not producing, so it gets none of it. Global Energy Monitor's estimate is not used.`;
  return `Production is ${level} – Block ${r.block} as a whole follows the EITI (Extractive Industries Transparency Initiative, Angola's EITI reports); this unit gets ${Math.round(r.share * 100)} % of the block, in proportion to Global Energy Monitor's estimates for the block's producing fields (a field without one counts as the block's average field), so the split inside the block is an approximation. Annual figures shown as a flat monthly profile. Source: EITI.`;
}

/** British Columbia: the BCER's field areas with their production (bcFields) – null when the BCER cannot be read. */
async function britishColumbia() {
  let fields;
  try {
    const d = await bcProduction({ log });
    fields = bcFields(d.areas, d);
  } catch (e) {
    log(`WARNING BCER production not read (${why(e)}) – no fields in British Columbia`);
    return null;
  }
  const producing = fields.filter((f) => f.oe12 > 0);
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  log(`BCER: ${fields.length} field areas (${producing.length} producing, to ${fields[0]?.to}): ${round(producing.reduce((t, f) => t + f.gas12, 0), 1)} bcm/y gas, ${kbd(producing.reduce((t, f) => t + f.oil12 + f.cond12, 0))} kb/d oil and condensate; ${fields.filter((f) => !f.outline).length} without an outline (placed at their wells)`);
  return { fields, to: fields[0]?.to };
}

/** A BCER field area (bcFields) as a field: reported monthly production, the operators' shares of it as licensees. */
/** Alberta and Saskatchewan: Petrinex's batteries in GEM's outlines and the oil sands schemes without a GEM unit (petrinexFields) – null without Petrinex. */
async function prairieProduction(units, aer) {
  // every GEM unit there but the oil sands ones the AER reports (mines, and in-situ schemes by approval number)
  const prairie = units.filter((f) => /alberta|saskatchewan/i.test(f.properties['StartState/Province'] ?? '') && f.geometry && !aer?.replaced.has(f.properties) && !approvalOf(f.properties.PipelineName));
  const views = prairie.map((f) => ({ p: f.properties, name: f.properties.PipelineName, geometry: f.geometry }));
  let plan;
  try {
    const prod = await petrinexProduction({ log });
    // GEM's in-situ units the AER does not report keep GEM's estimate: their operators' batteries are theirs
    const gemOnly = units.filter((f) => approvalOf(f.properties.PipelineName) && !aer?.insitu.has(f.properties)).map((f) => ({ name: '', operator: f.properties.Operator || '' }));
    const schemes = { matched: [...[...(aer?.insitu.values() ?? [])].map((x) => x.scheme), ...gemOnly], unmatched: aer?.unmatched ?? [] };
    plan = petrinexFields(prod, views, schemes);
  } catch (e) {
    log(`WARNING Petrinex production not read (${why(e)}) – Alberta and Saskatchewan keep GEM's estimates`);
    return null;
  }
  plan.reported = new Map([...plan.reported].map(([v, r]) => [v.p, r]));
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  for (const prov of ['Alberta', 'Saskatchewan']) {
    const rep = prairie.filter((f) => f.properties['StartState/Province'].includes(prov)).map((f) => plan.reported.get(f.properties));
    log(`Petrinex: ${rep.filter((r) => r.last12 > 0).length} of ${rep.length} GEM fields in ${prov} get production (to ${plan.to}): ${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d oil and condensate, ${round(rep.reduce((t, r) => t + r.gas12, 0), 1)} bcm/y raw gas`);
  }
  log(`Petrinex: ${plan.outside.batteries} batteries more than 10 km from any GEM field are left out – ${kbd(plan.outside.oil)} kb/d oil and condensate, ${round(plan.outside.gas, 1)} bcm/y gas`);
  log(`Petrinex: ${plan.schemes.length} oil sands schemes without a GEM unit added – ${kbd(plan.schemes.reduce((t, s) => t + s.oil12, 0))} kb/d (${plan.schemes.filter((s) => s.source === 'aer').length} with the AER's volumes at their operator's batteries)`);
  return plan;
}
function petrinexNote(r) {
  if (!r.batteries) return `Petrinex (Alberta and Saskatchewan's reporting system) has no producing battery in or near this field (monthly volumes to ${r.to}): its production, if any, is reported at batteries in a neighbouring field and counted there. Global Energy Monitor's estimate is not used, so it is not counted twice.`;
  const ops = r.operators.slice(0, 3).map((o) => `${titleCase(o.company)} ${Math.round(o.share * 100)} %`).join(', ');
  return `Production is reported monthly to Petrinex by the ${r.batteries} batteries in this field (within its outline, or within 10 km of it when no other outline is closer – battery positions come from their legal location), to ${r.to} – not an estimate. Oil includes condensate; gas is raw gas as produced. Operators of the batteries: ${ops}. Owners from Global Energy Monitor. Source: Petrinex public data, © Government of Alberta.`;
}
/** An oil sands scheme GEM has no unit for (petrinexFields' schemes) as a field at its batteries. */
function addOilSandsScheme(REGION, sc, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  let id = slug(sc.name);
  if (fieldInfo.some((f) => f.npdid === id)) id += `-${slug(sc.approvals[0] ?? 'scheme')}`;
  const refYear = sc.last12 > 0 ? Number(sc.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const opName = (o) => (sc.source === 'aer' ? operatorName(o) : titleCase(operatorName(o)));
  const operator = opName(sc.operator);
  const name = sc.source === 'aer' ? sc.name : titleCase(sc.name);
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'CA',
    countryName: 'Canada',
    name,
    fullName: `${name} (oil sands${sc.approvals.length ? `, AER approval${sc.approvals.length > 1 ? 's' : ''} ${sc.approvals.slice(0, 4).join(', ')}${sc.approvals.length > 4 ? ' …' : ''}` : ''})`,
    status: refYear ? 'Producing' : stoppedStatus(sc) ?? 'Unknown',
    rawStatus: null,
    hc: 'OIL',
    area: 'Alberta',
    areaKm2: null,
    basin: 'Western Canada Sedimentary Basin',
    operator,
    productionType: 'oil sands in-situ',
    discoveryYear: null,
    startYear: null,
    locationAccuracy: 'approximate',
    oe12: round(sc.last12, 4),
    oil12: round(sc.oil12, 4),
    gas12: round(sc.gas12, 4),
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  const licensees = sc.operators.map((o) => ({ company: opName(o.company), share: o.share }));
  fieldFeatures.push(feature({ type: 'Point', coordinates: sc.point }, props));
  fieldInfo.push({ ...props, licensees, monthly: sc.monthly });
  const note = sc.source === 'aer'
    ? `Production is the crude bitumen reported to the Alberta Energy Regulator for ${sc.approvals.length > 1 ? `${sc.approvals.length} in-situ schemes of ${operator}` : 'this in-situ scheme'} (AER ST53, approval${sc.approvals.length > 1 ? 's' : ''} ${sc.approvals.join(', ')}; monthly to ${sc.to}) – not an estimate. Global Energy Monitor has no unit for ${sc.approvals.length > 1 ? 'them' : 'it'}: the position is the middle of the operator's oil sands batteries in the ${sc.area} area as reported to Petrinex, so it is approximate.`
    : `Production is reported monthly to Petrinex by ${sc.batteries} oil sands batter${sc.batteries > 1 ? 'ies' : 'y'} of ${operator} within ${15} km of each other (to ${sc.to}) – not an estimate; the AER lists the operator's schemes${sc.approvals.length ? ` (approval${sc.approvals.length > 1 ? 's' : ''} ${sc.approvals.slice(0, 6).join(', ')}${sc.approvals.length > 6 ? ' …' : ''})` : ''}, Global Energy Monitor has no unit for them. Named after the largest battery; the position is that battery's legal location (approximate). Source: Petrinex public data, © Government of Alberta.`;
  fieldDocs.push({
    npdid: id,
    name,
    note,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: operator ? [{ company: operator, from: null, to: null }] : [],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(sc.monthly),
  });
}

/** The state sources (wellFields in statewells.mjs): who publishes, the name of their field level, the field key. */
const STATES = {
  'North Dakota': { abbr: 'nd', source: 'North Dakota Department of Mineral Resources (Monthly Production Report)', short: 'the North Dakota Department of Mineral Resources', unit: 'field', basin: () => 'Williston', fieldKey: (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(), get: () => ndicProduction({ log }) },
  'New Mexico': { abbr: 'nm', source: 'New Mexico Oil Conservation Division (production per well, via GO-TECH, New Mexico Tech)', short: 'the New Mexico Oil Conservation Division', unit: 'pool', basin: ([lon, lat]) => (lat < 34 ? 'Permian' : lon < -106 ? 'San Juan' : lon > -105.5 && lat > 36 ? 'Raton' : null), fieldKey: nmFieldKey, get: () => gotechProduction({ log }) },
};
/**
 * North Dakota and New Mexico: the wells reported to the state in GEM's units, and the rest per field or pool
 * (wellFields) – { reported: Map unit → report, groups: [...with state], plans: { state: plan } }, or null when neither
 * state can be read.
 */
async function stateProduction(units) {
  const reported = new Map();
  const groups = [];
  const plans = {};
  const kbd = (msm3) => Math.round((msm3 * 1e6 * BBL_PER_SM3) / 365 / 1000);
  for (const [state, S] of Object.entries(STATES)) {
    const own = units.filter((f) => f.properties['StartState/Province'] === state).map((f) => f.properties);
    let plan;
    try {
      plan = wellFields(await S.get(), own, { fieldKey: S.fieldKey });
    } catch (e) {
      log(`WARNING ${state}: production per well not read (${why(e)}) – GEM's estimates kept`);
      continue;
    }
    plans[state] = plan;
    for (const [u, r] of plan.reported) reported.set(u, { ...r, state });
    for (const g of plan.groups) groups.push({ ...g, state });
    const rep = [...plan.reported.values()];
    log(`${state}: ${kbd(plan.total.oil12)} kb/d oil and condensate, ${round(plan.total.gas12, 1)} bcm/y gas reported (to ${plan.to}) – ${rep.filter((r) => !r.idle).length} of ${own.length} GEM units matched (${kbd(rep.reduce((t, r) => t + r.oil12, 0))} kb/d), ${rep.filter((r) => r.idle).length} whose operator reports nothing there set to zero, ${plan.unmatched.length} keep GEM's estimate${plan.unmatched.length ? ` (${plan.unmatched.slice(0, 4).map((u) => u.PipelineName).join(', ')})` : ''}`);
    log(`${state}: ${plan.groups.length} ${S.unit}s added for the wells no GEM unit takes – ${kbd(plan.groups.reduce((t, g) => t + g.oil12, 0))} kb/d; ${plan.left.groups} smaller ones left out – ${kbd(plan.left.oil12)} kb/d, ${round(plan.left.gas12, 2)} bcm/y`);
  }
  return Object.keys(plans).length ? { reported, groups, plans } : null;
}
function stateNote(r) {
  const S = STATES[r.state];
  if (r.idle) return `${S.short[0].toUpperCase()}${S.short.slice(1)} reports no production by this operator in this ${S.unit === 'pool' ? 'formation' : 'field'} (monthly production per well, to ${r.to}): the wells there are reported by other operators today and counted at their units, or at the ${S.unit}s shown for operators Global Energy Monitor has no unit for. Global Energy Monitor's estimate is not used, so it is not counted twice.`;
  const first = r.monthly.find((x) => x.oe > 0);
  const ops = r.operators.slice(0, 3).map((o) => `${rrcOperatorName(o.company)} ${Math.round(o.share * 100)} %`).join(', ');
  return `Production is reported monthly per well to ${S.short} (${r.wells} producing wells of ${ops}${first ? `, from ${first.y}` : ''} to ${r.to}) – not an estimate. Oil includes condensate; gas is gas as produced. Owners from Global Energy Monitor.`;
}
/** Wells no GEM unit takes, one field (ND) or pool (NM) – a point at their middle; its id, or null without a position. */
function addStateGroup(REGION, g, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  const S = STATES[g.state];
  if (!g.point) {
    log(`${g.state}: ${g.group} has no well position – left out`);
    return null;
  }
  const place = titleCase(g.group.replace(/\s*;\s*/, '; ').replace(/\s+/g, ' ').trim());
  const name = g.hasUnits ? `${place} (other operators)` : place;
  let id = slug(`${S.abbr} ${name}`);
  if (fieldInfo.some((f) => f.npdid === id)) id += '-2';
  const refYear = g.last12 > 0 ? Number(g.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const operator = g.operator ? rrcOperatorName(g.operator) : null;
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'US',
    countryName: 'United States',
    name,
    fullName: `${place} ${S.unit} (${g.state}, United States)${g.hasUnits ? ' – operators Global Energy Monitor lists no unit for' : ''}`,
    status: refYear ? 'Producing' : stoppedStatus(g) ?? 'Unknown',
    rawStatus: null,
    hc: hcOf('', g.oil12, g.gas12),
    area: g.state,
    areaKm2: null,
    basin: S.basin(g.point),
    operator,
    productionType: null,
    discoveryYear: null,
    startYear: null,
    locationAccuracy: 'approximate',
    oe12: round(g.last12, 4),
    oil12: round(g.oil12, 4),
    gas12: round(g.gas12, 4),
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  const licensees = g.operators.map((o) => ({ company: rrcOperatorName(o.company), share: o.share }));
  fieldFeatures.push(feature({ type: 'Point', coordinates: g.point }, props));
  fieldInfo.push({ ...props, licensees, monthly: g.monthly });
  const ops = g.operators.slice(0, 4).map((o) => `${rrcOperatorName(o.company)} ${Math.round(o.share * 100)} %`).join(', ');
  fieldDocs.push({
    npdid: id,
    name,
    note: `Production is reported monthly per well to ${S.short} (${g.wells} producing wells in the ${place} ${S.unit}${g.hasUnits ? ' operated by companies Global Energy Monitor has no unit for here' : ', which Global Energy Monitor has no unit for'}; to ${g.to}) – not an estimate. Operators: ${ops}. The position is the middle of the wells, weighted by their production, so it is approximate; the operators stand in for the owners.`,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: operator ? [{ company: operator, from: null, to: null }] : [],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(g.monthly),
  });
  return props.id;
}
/**
 * A field GEM lists whole beside its operator units (the Wolfcamp and Bone Spring plays across Texas and New Mexico)
 * keeps GEM's estimate while its parts – counted through it only – carry the regulators' production. When every part
 * has reported production, the whole becomes their sum.
 */
function rollUpParts(fieldFeatures, fieldInfo, fieldDocs, reportedIds) {
  const info = new Map(fieldInfo.map((x) => [x.id, x]));
  const partsOf = new Map();
  for (const x of fieldInfo) if (x.partOf) partsOf.set(x.partOf, [...(partsOf.get(x.partOf) ?? []), x]);
  for (const [pid, parts] of partsOf) {
    if (reportedIds.has(pid)) continue;
    const parent = info.get(pid);
    if (!parts.every((x) => reportedIds.has(x.id))) {
      if (parts.some((x) => reportedIds.has(x.id))) log(`roll-up: ${parent.name} keeps GEM's estimate – ${parts.filter((x) => !reportedIds.has(x.id)).length} of its ${parts.length} parts have none reported`);
      continue;
    }
    const by = new Map();
    for (const x of parts) for (const r of x.monthly) {
      const k = r.y * 12 + r.m - 1;
      const v = by.get(k) ?? { y: r.y, m: r.m, oil: 0, gas: 0, ngl: 0, cond: 0, oe: 0, water: null };
      for (const key of ['oil', 'gas', 'ngl', 'cond', 'oe']) v[key] = round(v[key] + (r[key] ?? 0), 6);
      by.set(k, v);
    }
    const monthly = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    const sum = (k) => round(parts.reduce((t, x) => t + (x[k] ?? 0), 0), 4);
    const was = parent.oe12;
    const upd = { oil12: sum('oil12'), gas12: sum('gas12'), oe12: sum('oe12'), prodYear: Math.max(...parts.map((x) => x.prodYear ?? 0)) || null, status: 'Producing' };
    Object.assign(parent, upd, { monthly });
    const feat = fieldFeatures.find((f) => f.properties.id === pid);
    Object.assign(feat.properties, upd);
    const doc = fieldDocs.find((d) => d.npdid === parent.npdid);
    const states = [...new Set(parts.map((x) => x.area).filter(Boolean))].join(' and ');
    doc.note = `Production is the sum of the ${parts.length} operator units shown as its parts, each reported monthly to its state's regulator (${states}) – not Global Energy Monitor's estimate for the play as a whole. Operators not listed by Global Energy Monitor here are shown on their own and not included.`;
    doc.production = compactProduction(monthly);
    for (const x of parts) {
      const d = fieldDocs.find((dd) => dd.npdid === x.npdid);
      d.note = d.note.replace(`which GEM also lists with its own estimate – totals on the map count ${parent.name} only.`, `which GEM also lists whole – on the map ${parent.name} is the sum of its parts, and totals count it only.`);
    }
    reportedIds.add(pid);
    log(`roll-up: ${parent.name} = its ${parts.length} parts' reported production, ${round(upd.oe12, 1)} MSm³ o.e./y (GEM's estimate ${round(was, 1)})`);
  }
}

function addBcField(REGION, f, fieldGeometry, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  if (!f.geometry) return;
  let id = slug(f.name);
  if (fieldInfo.some((x) => x.npdid === id)) id += '-bc';
  const refYear = f.oe12 > 0 ? Number(f.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const liquids = f.oil12 + f.cond12, total = liquids + f.gas12;
  const hc = !total ? null : f.gas12 / total > 0.8 ? (f.cond12 > f.oil12 ? 'GAS/CONDENSATE' : 'GAS') : liquids / total > 0.85 ? 'OIL' : 'OIL/GAS';
  const operator = f.operators[0]?.company ?? null;
  const name = titleCase(f.name);
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'CA',
    countryName: 'Canada',
    name,
    fullName: `${name} (BCER field area ${f.code})`,
    status: refYear ? 'Producing' : stoppedStatus(f) ?? 'Unknown',
    rawStatus: null,
    hc,
    area: 'British Columbia',
    areaKm2: f.outline ? areaKm2(f.geometry) : null,
    basin: 'Western Canada Sedimentary Basin',
    operator,
    productionType: null,
    discoveryYear: null,
    startYear: null,
    locationAccuracy: f.outline ? 'exact' : 'approximate',
    oe12: round(f.oe12, 4),
    oil12: round(liquids, 4),
    gas12: round(f.gas12, 4),
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  // the BCER publishes operators, not equity: each operator's share of the area's production stands in for ownership
  const licensees = f.operators.map((o) => ({ company: o.company, share: o.share }));
  fieldFeatures.push(feature(f.outline ? fieldGeometry(f.geometry) : f.geometry, props));
  fieldInfo.push({ ...props, licensees, monthly: f.monthly });
  const first = f.monthly.find((x) => x.oe > 0);
  fieldDocs.push({
    npdid: id,
    name,
    note: `Production is reported monthly to the BC Energy Regulator for the ${f.wells} well completions in field area ${f.code}${first ? `, from ${first.y}` : ''} to ${f.to} – not an estimate. Gas is raw gas as produced; oil and condensate are listed apart. The BCER publishes operators, not owners: the companies listed are the operators with their share of the last 12 months' production. ${f.outline ? 'Outline: BCER field boundaries (DataBC).' : 'No outline published: the position is the median of the producing wells.'} Contains information licensed under the BC Energy Regulator Open Data Licence.`,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: operator ? [{ company: operator, from: null, to: null }] : [],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(f.monthly),
  });
}

/** An oil sands mine from the AER (aerFields) as a field: reported monthly bitumen, owners from MINES. */
function addMine(REGION, m, { fieldFeatures, fieldInfo, fieldDocs, refYears }) {
  let id = slug(m.name);
  if (fieldInfo.some((f) => f.npdid === id)) id += '-mine';
  const refYear = m.last12 > 0 ? Number(m.to.slice(0, 4)) : null;
  if (refYear) refYears.add(refYear);
  const operator = m.owners[0][0];
  const props = {
    id: `${REGION.id}-field-${id}`,
    npdid: id,
    kind: 'field',
    country: 'CA',
    countryName: 'Canada',
    name: m.name,
    fullName: `${m.name} (oil sands mine)`,
    status: refYear ? 'Producing' : 'Unknown',
    rawStatus: null,
    hc: 'oil',
    area: 'Alberta',
    areaKm2: null,
    basin: null,
    operator,
    productionType: 'oil sands mining',
    discoveryYear: null,
    startYear: null,
    locationAccuracy: 'approximate',
    oe12: round(m.last12, 4),
    oil12: round(m.last12, 4),
    gas12: 0,
    prodYear: refYear,
    remainingOe: null,
    recoverableOe: null,
    url: null,
  };
  const licensees = m.owners.map(([company, share]) => ({ company, share }));
  fieldFeatures.push(feature({ type: 'Point', coordinates: m.coords }, props));
  fieldInfo.push({ ...props, licensees, monthly: m.monthly });
  fieldDocs.push({
    npdid: id,
    name: m.name,
    note: `Production is the crude bitumen reported to the Alberta Energy Regulator for plant ${m.facility} (${m.aerName}; AER ST39, monthly to ${m.to}) – not an estimate. Global Energy Monitor has no production for the oil sands mines; owners from the companies' reports, the position is the plant site.`,
    description: [],
    images: [],
    reserves: null,
    licensees: licensees.map((l) => ({ ...l, sdfi: null })),
    operators: [{ company: operator, from: null, to: null }],
    statusHistory: [],
    investmentExpected: null,
    production: compactProduction(m.monthly),
  });
}

/**
 * GEM lists some big fields twice: the field and, as units of their own, the company assets or development
 * phases inside it (see subunitIds in basins.mjs), and some under names no rule can match (overlaps.mjs). Each part gets `partOf` (the field's id) and `sub`, which
 * production totals skip: 1 – the field has no operator, so the part still counts for its operator; 2 – the
 * field carries the operator itself, so the part counts nowhere. Company equity follows the same rule with
 * owners: a part's owners count only when the field has none.
 */
function markSubunits(fieldFeatures, fieldInfo, fieldDocs, standalone = new Set()) {
  // points added from a regulator's wells (`standalone`) are neither parts nor wholes: GEM does not list them
  const points = fieldFeatures
    .filter((f) => f.properties.oe12 > 0 && !standalone.has(f.properties.id))
    .map((f) => {
      const [lon, lat] = labelPoint(f.geometry);
      return { id: f.properties.id, name: f.properties.name, oe12: f.properties.oe12, lon, lat };
    });
  const parentOf = fieldParts(points);
  const info = new Map(fieldInfo.map((x) => [x.id, x]));
  for (const f of fieldFeatures) {
    const parentId = parentOf.get(f.properties.id);
    if (!parentId) continue;
    const parent = info.get(parentId), own = info.get(f.properties.id);
    f.properties.partOf = parentId;
    f.properties.sub = parent.operator ? 2 : 1;
    Object.assign(own, { partOf: parentId, sub: f.properties.sub });
    if (parent.licensees.length) own.licensees = [];
    if (parent.operator) own.operator = null;
    const doc = fieldDocs.find((d) => d.npdid === f.properties.npdid);
    doc.partOf = { id: parentId, name: parent.name };
    const why = overlapOf(f.properties.id)?.why;
    doc.note = why
      ? `${doc.note} GEM lists this production twice: ${why}. Totals on the map count ${parent.name} only.`
      : `${doc.note} This unit is part of ${parent.name}, which GEM also lists with its own estimate – totals on the map count ${parent.name} only.`;
  }
  log(`sub-units: ${parentOf.size} producing units are parts of another field (${round([...parentOf.keys()].reduce((s, id) => s + info.get(id).oe12, 0), 1)} MSm³ o.e./y left out of totals)`);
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
  const zip = readFileSync(await download('OOGPs_v1.0.0.zip', URLS.oogps));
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

async function finishRegion(REGION, write, { fieldFeatures, fieldInfo, refYears, pplFeatures, fclFeatures, aer, anh, rrc, bc, sener, meei, eiti, ptx, st, cal }) {
  const stNames = st ? Object.keys(st.plans).join(' and ') : '';

  // not available from these sources
  await write('wellbores.geojson', fc([]));
  await write('licences.geojson', fc([]));
  await write('quadrants.geojson', fc([]));

  // ---- Companies -----------------------------------------------------------
  const latestYear = Math.max(...refYears);
  await write(
    'companies.json',
    buildCompanies(fieldInfo, {
      cutoff: String(latestYear),
      note: `Equity production = GEM annual production estimate × ownership share (parent companies as listed by Global Energy Monitor). Reference years differ between fields.${aer ? ' Alberta oil sands: production reported to the Alberta Energy Regulator; GEM lists no owners for the in-situ schemes.' : ''}${ptx ? ' Alberta and Saskatchewan: production reported per battery to Petrinex, owners from GEM; oil sands schemes without a GEM unit list their operator.' : ''}${anh ? ' Colombia: production reported to the ANH, owners from GEM.' : ''}${sener ? ' Mexico: production reported to SENER, owners from GEM.' : ''}${meei ? ' Trinidad and Tobago: production reported per company to the MEEI, spread over each operator\'s fields; owners from GEM.' : ''}${eiti ? ' Angola: the country\'s production spread over its blocks as the EITI reports them; owners from GEM.' : ''}${rrc ? ' Texas: production reported to the Railroad Commission of Texas, owners from GEM.' : ''}${st ? ` ${stNames}: production reported per well to the state, owners from GEM; fields and pools without a GEM unit list their operators.` : ''}${bc ? ' British Columbia: production reported to the BC Energy Regulator; the BCER publishes operators, not owners, so each operator stands in with its share of the production it operates.' : ''}`,
    }),
  );

  // ---- Summary ---------------------------------------------------------------
  // parts of another field (GEM sub-units) are already in that field's estimate
  const counted = fieldFeatures.filter((f) => !f.properties.sub);
  const top = counted
    .map((f) => f.properties)
    .filter((p) => p.oe12 > 0)
    .sort((a, b) => b.oe12 - a.oe12)
    .slice(0, 15)
    .map((p) => ({ id: p.id, name: p.name, oe12: p.oe12, hc: p.hc }));
  const tot = { oil: 0, gas: 0, ngl: 0, cond: 0, oe: 0 };
  for (const p of counted.map((f) => f.properties)) {
    tot.oil += p.oil12;
    tot.gas += p.gas12;
    tot.oe += p.oe12;
  }
  for (const k in tot) tot[k] = round(tot[k], 2);
  const perCountry = {};
  for (const p of counted.map((f) => f.properties)) perCountry[p.country] = round((perCountry[p.country] ?? 0) + p.oe12, 3);
  await write('summary.json', {
    country: REGION.id.toUpperCase(),
    name: REGION.name,
    source: `Global Energy Monitor (GOGET, GOIT, GGIT) · OOGPs platform dataset (Zenodo)${aer ? ' · Alberta Energy Regulator (ST39, ST53)' : ''}${ptx ? ' · Petrinex public data (Alberta and Saskatchewan conventional volumetric data)' : ''}${anh ? ' · Agencia Nacional de Hidrocarburos (producción fiscalizada)' : ''}${sener ? ' · Secretaría de Energía (SENER, producción de hidrocarburos por pozo, datos.gob.mx)' : ''}${meei ? ' · Ministry of Energy and Energy Industries, Trinidad and Tobago (Consolidated Monthly Bulletins)' : ''}${eiti ? ' · EITI (Extractive Industries Transparency Initiative) database, production per project' : ''}${rrc ? ' · Railroad Commission of Texas (Production Data Query dump)' : ''}${st ? Object.keys(st.plans).map((s) => ` · ${STATES[s].source}`).join('') : ''}${bc ? ' · BC Energy Regulator (production data, field boundaries on DataBC)' : ''}`,
    licence: `CC BY 4.0${aer ? ' · AER: non-commercial use, AER named as source' : ''}${ptx ? ` · Petrinex: © Government of Alberta, non-commercial use with the Crown copyright acknowledged (${PETRINEX_TERMS})` : ''}${anh ? ' · ANH: non-commercial use, ANH named as source' : ''}${sener ? ' · SENER: CC BY 4.0' : ''}${meei ? ' · MEEI: statistics reproduced with acknowledgement of the source' : ''}${eiti ? ' · EITI: open data (EITI Open Data Policy, CC BY 4.0 preferred), EITI named as source' : ''}${rrc ? ' · RRC: public information' : ''}${st?.plans['North Dakota'] ? ` · North Dakota DMR: public information, no warranty (${NDIC_DISCLAIMER})` : ''}${st?.plans['New Mexico'] ? ' · New Mexico OCD: public records, GO-TECH (PRRC, New Mexico Tech) named as source' : ''}${bc ? ` · Contains information licensed under the BC Energy Regulator Open Data Licence (${BCER_LICENCE_URL})` : ''}`,
    fetchedAt: new Date().toISOString(),
    productionCutoff: String(latestYear),
    note: `${aer ? `Alberta's oil sands use the bitumen production reported to the Alberta Energy Regulator, monthly: ${aer.mines.length} mines (ST39, to ${aer.mines[0]?.to}) and ${aer.insitu.size} in-situ schemes (ST53, to ${[...aer.insitu.values()][0]?.to}). ` : ''}${bc ? `British Columbia's fields are the BC Energy Regulator's field areas with their reported monthly production (to ${bc.to}). ` : ''}${ptx ? `Alberta's and Saskatchewan's fields use the production their batteries report monthly to Petrinex (to ${ptx.to}), each battery in the GEM field outline it lies in; ${ptx.schemes.length} oil sands schemes GEM has no unit for are added at their batteries. ` : ''}${anh ? `Colombia uses the production per field reported to the Agencia Nacional de Hidrocarburos, monthly to ${anh.to} (${anh.reported.size} units). ` : ''}${rrc ? `Texas uses the production per lease reported to the Railroad Commission of Texas, monthly to ${rrc.to} (${rrc.reported.size} units; leases outside them are not shown). ` : ''}${st ? Object.entries(st.plans).map(([s, plan]) => `${s} uses the production per well reported to ${STATES[s].short}, monthly to ${plan.to}: in GEM's field × operator units where the operator matches, the rest added per ${STATES[s].unit} at the middle of its wells (${plan.groups.length} ${STATES[s].unit}s). `).join('') : ''}${sener ? `Mexico uses the production per well reported to the Secretaría de Energía, monthly to ${sener.to} (${sener.reported.size} units${sener.months < 12 ? `; ${sener.months} months published so far, scaled to a year` : ''}). ` : ''}${meei ? `Trinidad and Tobago uses the production per company reported to the Ministry of Energy and Energy Industries, monthly to ${meei.to}, spread over each operator's fields (the split between an operator's fields is an approximation). ` : ''}${eiti ? `Angola's ${eiti.scaled ? `crude oil and gas production in ${eiti.totals.year} (EIA)` : `production in ${eiti.year}`} is spread over its blocks in the proportions the EITI reports for ${eiti.year}, and over each block's fields in proportion to GEM's estimates (${eiti.blocks.size} blocks; the split inside a block is an approximation). ` : ''}${aer || bc || anh || rrc || sener || meei || eiti || ptx || st ? 'Elsewhere f' : 'F'}ield production is Global Energy Monitor's latest annual estimate per field (reference years ${Math.min(...refYears)}–${latestYear}), not reported monthly data, and covers only the ${counted.filter((f) => f.properties.oe12 > 0).length} fields GEM has estimates for (company assets and development phases GEM also lists inside a field are not counted twice).${cal ? [...cal].map(([country, c]) => ` ${country}: GEM's oil estimates from before ${c.staleBefore} (${c.why}) are scaled by ${c.factor} so that its fields add up to the EIA's crude oil production in ${c.year}.`).join('') : ''} Platforms are satellite detections without names or operators.`,
    counts: {
      fields: fieldFeatures.length,
      producingFields: fieldFeatures.filter((f) => f.properties.status === 'Producing').length,
      facilities: fclFeatures.length,
      activeFacilities: fclFeatures.filter((f) => f.properties.active).length,
      pipelines: pplFeatures.length,
      discoveries: 0,
      wellbores: 0,
    },
    last12: tot,
    yearly: [{ y: latestYear, ...tot, partial: false, months: 12 }],
    topFields: top,
    perCountry,
  });

  log(`done → ${REGION.id}`);
}

/** Warn about GEM countries that no region claims – they would silently be missing from the map. */
let coverageChecked = false;
async function checkCoverage() {
  if (coverageChecked) return;
  coverageChecked = true;
  const [areas, points] = await Promise.all([loadJson('goget_areas_latest.geojson', URLS.gogetAreas), loadJson('goget_map_latest.geojson', URLS.gogetPoints)]);
  const names = new Set([...areas.features, ...points.features].flatMap((f) => splitCountries(f.properties.CountriesOrAreas)));
  const unassigned = [...names].filter((c) => !ALL_GEM_COUNTRIES.has(c) && !NATIONAL_SOURCE_COUNTRIES.has(c)).sort();
  if (unassigned.length) log(`WARNING – GEM countries not assigned to any region: ${unassigned.join(', ')}`);
}

/** All GOGET units (outlines + points), downloaded once into .cache/gem – for national sources that
 * borrow GEM's ownership data (fetch-ens.mjs). */
export async function gemUnits() {
  const [areas, points] = await Promise.all([loadJson('goget_areas_latest.geojson', URLS.gogetAreas), loadJson('goget_map_latest.geojson', URLS.gogetPoints)]);
  return [...areas.features, ...points.features];
}

/** Build one or more GEM regions (ids from GEM_REGIONS). */
export async function build(regionIds) {
  for (const id of regionIds) if (!GEM_REGIONS[id]) throw new Error(`unknown region ${id} – one of ${Object.keys(GEM_REGIONS)}, all`);
  await checkCoverage();
  for (const id of regionIds) await buildRegion(id);
}

if (isMain(import.meta.url)) {
  const arg = process.argv[2] ?? 'me';
  build(arg === 'all' ? Object.keys(GEM_REGIONS) : [arg]).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
