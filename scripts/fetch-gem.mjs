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
 *   - Iraq only (region "me"): the oil its fields are reported with to the EITI, instead of GEM's estimates (scripts/eiti.mjs)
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
import { mkdir, rm } from 'node:fs/promises';
import { areaKm2, buildCompanies, compactProduction, dataDir, fc, feature, fieldPoints, isMain, labelPoint, round, titleCase, writer } from './lib.mjs';
import { GEM_REGIONS } from './gem-regions.mjs';
import { areaOf } from './sources.mjs';
import { idAllocator } from './gemIds.mjs';
import { operatorName } from './aer.mjs';
import { operatorName as anhOperatorName } from './anh.mjs';
import { operatorName as rrcOperatorName } from './rrc.mjs';
import { LICENCE_URL as BCER_LICENCE_URL } from './bcer.mjs';
import { TERMS_URL as PETRINEX_TERMS } from './petrinex.mjs';
import { DISCLAIMER_URL as NDIC_DISCLAIMER } from './ndic.mjs';
import { alaskaGasNote } from './alaskaGas.mjs';
import { loadGogetReserves } from './gogetReserves.mjs';
import { loadJson, log, URLS } from './gemFeeds.mjs';
import { fieldName, hcOf, matchOperator, parseOwners, simplifyFieldGeometry, splitCountries } from './gemText.mjs';
import {
  angolaProduction, anhNote, britishColumbia, calOf, canadaOilSands, colombiaProduction, eiaCalibration, eitiNote, eitiReported, meeiNote, mexicoProduction, northSlopeGas, petrinexNote, prairieProduction, rrcNote, senerNote, stateNote, stateProduction, STATES, stoppedStatus, texasProduction, trinidadProduction,
} from './gemReports.mjs';
import { calNote, calSummary, isScaled, partCal } from './calibration.mjs';
import { fieldParts } from './overlaps.mjs';
import { addBcField, addMine, addOilSandsScheme, addStateGroup, markSubunits, rollUpParts } from './gemFields.mjs';
import { gemPipelines, gemPlatforms, matchers, NATIONAL_SOURCE_COUNTRIES } from './gemInfrastructure.mjs';
import { crowdedPoints, placeField } from './gemPlaces.mjs';
import { figureFor, figureNote, missingFigures, wrongFigure } from './fieldFigures.mjs';
import { reportedNote } from './eiti.mjs';
import { leftOut } from './idleFields.mjs';

const THIS_YEAR = new Date().getUTCFullYear();
const BBL_PER_SM3 = 6.2898;

const ALL_GEM_COUNTRIES = new Set(Object.values(GEM_REGIONS).flatMap((r) => Object.keys(r.countries)));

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
  // Iraq: the oil reported per field to the EITI goes before GEM's estimate, however new that is
  const eitiOil = countryNames.includes('Iraq') ? await eitiReported('Iraq') : new Map();
  // North Dakota and New Mexico: the production per well reported to the state replaces GEM's estimates
  const st = REGION.id === 'us' ? await stateProduction(units) : null;
  const nextId = idAllocator(units.map((f) => f.properties.ProjectID));
  const idOf = new Map(); // unit → id, following GEM's names (overlaps.mjs, idleFields.mjs and links use them)
  const seenProject = new Set(); // the areas feed and the points feed are disjoint (points only for units without an outline), but be safe
  for (const { properties: p } of units) {
    if (p.ProjectID && seenProject.has(p.ProjectID)) continue;
    seenProject.add(p.ProjectID);
    if (!aer?.replaced.has(p)) idOf.set(p, nextId(p.ProjectID, fieldName(p.PipelineName))); // replaced: an oil sands mine, added from the AER below
  }
  const isLeftOut = (p) => leftOut(`${REGION.id}-field-${idOf.get(p)}`, p.Status);
  // Venezuela, Iran …: GEM's oil estimates scaled down to the country's production (calibration.mjs)
  const oilRows = new Map(); // unit → its oil estimate or published figure
  const estimated = [];
  for (const f of units) {
    const p = f.properties, id = `${REGION.id}-field-${idOf.get(p)}`;
    if (!idOf.has(p) || isLeftOut(p)) continue;
    const years = { oil: p.ProdOil > 0 ? Number(p.ProdOilYear) || null : null, gas: p.ProdGas > 0 ? Number(p.ProdGasYear) || null : null };
    const published = eitiOil.get(id)?.oil ?? figureFor(id, wrongFigure(id, years)?.oil ? { ...years, oil: null } : years)?.oil;
    const oil = published ?? (years.oil && years.oil <= THIS_YEAR && !wrongFigure(id, years)?.oil ? p.ProdOil / BBL_PER_SM3 : 0);
    const oe = oil + (years.gas ? p.ProdGas / 1000 : 0);
    if (!(oe > 0)) continue;
    const [lon, lat] = labelPoint(f.geometry);
    estimated.push({ id, name: fieldName(p.PipelineName), oe12: oe, lon, lat });
    if (oil) oilRows.set(p, { id, oil, year: years.oil, fixed: !!published });
  }
  const partIds = fieldParts(estimated);
  const oilById = new Map([...oilRows.values()].map((r) => [r.id, r.oil]));
  for (const r of oilRows.values()) Object.assign(r, { part: partIds.has(r.id), whole: oilById.get(partIds.get(r.id)) ?? 0 });
  const cal = eiaCalibration(units, countryNames, (p) => oilRows.get(p));
  const calFor = (p) => partCal(calOf(cal, p), oilRows.get(p)?.oil, oilRows.get(p)?.whole);
  // Alaska: GEM's gas for the North Slope is gross – nearly all of it is pumped back
  const ak = REGION.id === 'us' ? northSlopeGas(units) : null;
  const gogetReserves = loadGogetReserves();
  const reservesSource = `Global Energy Monitor (GOGET${gogetReserves.release ? `, ${gogetReserves.release}` : ''})`;
  const reservesOf = (unitId) => (unitId && gogetReserves.units[unitId]) || null;
  let withReserves = 0;
  const fieldFeatures = [];
  const fieldInfo = [];
  const prodById = new Map();
  const fieldDocs = [];
  const crowded = crowdedPoints(units.map((f) => f.geometry));
  const reportedIds = new Set(); // fields with a regulator's production (not GEM's estimate)
  let refYears = new Set();

  for (const f of units) {
    const p = f.properties;
    if (!idOf.has(p)) continue;
    const reported = aer?.insitu.get(p);
    const anhRep = anh?.reported.get(p);
    const rrcRep = rrc?.reported.get(p);
    const senerRep = sener?.reported.get(p);
    const meeiRep = meei?.reported.get(p);
    const eitiRep = eiti?.reported.get(p);
    const ptxRep = ptx?.reported.get(p);
    const stRep = st?.reported.get(p);
    if (reservesOf(p.ProjectID)) withReserves++;
    // an AER scheme is shown under its own name, its id follows GEM's
    const gemName = fieldName(p.PipelineName);
    const name = reported?.scheme.name || (anhRep?.name && titleCase(anhRep.name)) || gemName;
    const id = idOf.get(p);

    const oilYear = Number(p.ProdOilYear) || null, gasYear = Number(p.ProdGasYear) || null;
    const wrong = wrongFigure(`${REGION.id}-field-${id}`, { oil: p.ProdOil > 0 ? oilYear : null, gas: p.ProdGas > 0 ? gasYear : null });
    const oilOk = p.ProdOil > 0 && oilYear && oilYear <= THIS_YEAR && !wrong?.oil;
    const gasOk = p.ProdGas > 0 && gasYear && gasYear <= THIS_YEAR && !wrong?.gas;
    const eitiFig = eitiOil.get(`${REGION.id}-field-${id}`);
    const figure = eitiFig ?? figureFor(`${REGION.id}-field-${id}`, { oil: oilOk ? oilYear : null, gas: gasOk ? gasYear : null }); // a published figure (fieldFigures.mjs)
    let oilY = figure?.oil ? figure.oil : oilOk ? p.ProdOil / BBL_PER_SM3 : 0; // million bbl/y → MSm³/y
    let gasY = figure?.gas ? figure.gas : gasOk ? p.ProdGas / 1000 : 0; // million m³/y → GSm³/y
    let refYear = (eitiFig?.year ?? Math.max(figure?.year ?? 0, oilOk && !figure?.oil ? oilYear : 0, gasOk && !figure?.gas ? gasYear : 0)) || null;
    let monthly = [];
    let idle = null; // the estimate of a field that does not produce: shown, not counted (idleFields.mjs)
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
      const c = calFor(p);
      if (!figure?.oil && oilOk && isScaled(c, oilYear)) oilY *= c.factor;
      if (gasOk && !figure?.gas && ak?.keys.has(p)) gasY *= ak.factor;
      if (isLeftOut(p)) idle = { oe: round(oilY + gasY, 4), year: refYear };
      else refYears.add(refYear);
      for (let m = 1; m <= 12; m++) monthly.push({ y: refYear, m, oil: oilY / 12, gas: gasY / 12, ngl: null, cond: null, oe: (oilY + gasY) / 12, water: null });
    }
    const history = monthly, estimate = [oilY, gasY];
    if (idle) {
      oilY = gasY = 0;
      refYear = null;
      monthly = [];
    }
    prodById.set(id, monthly);

    const owners = parseOwners(p.Parent || p.Owner, p.Owner).sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
    // the AER names the scheme's operator today; GEM's can be years old
    const operator = (reported && operatorName(reported.scheme.operator))
      || matchOperator((anhRep?.operator ? anhOperatorName(anhRep.operator) : rrcRep?.mode === 'unit' && rrcRep.operator ? rrcOperatorName(rrcRep.operator) : stRep?.operator ? rrcOperatorName(stRep.operator) : senerRep?.operator || p.Operator || '').trim(), owners);
    const anyRep = anhRep ?? rrcRep ?? senerRep ?? meeiRep ?? eitiRep ?? ptxRep ?? stRep;
    if (reported || anyRep) reportedIds.add(`${REGION.id}-field-${id}`);
    const stopped = !refYear && anyRep ? stoppedStatus(anyRep) : null;
    const status = refYear ? 'Producing' : stopped ? stopped : /operat/i.test(p.Status) ? 'Producing' : /mothball|idle/i.test(p.Status) ? 'Production suspended' : /decommission|abandon|retired/i.test(p.Status) ? 'Shut down' : 'Unknown';
    const hc = hcOf(p.FuelType, ...estimate);
    const country = regionCountry(p.CountriesOrAreas);
    const place = placeField(`${REGION.id}-field-${id}`, f.geometry, crowded);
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
      areaKm2: areaKm2(place.geometry),
      basin: p.Basin || null,
      operator,
      productionType: p.ProductionType || null,
      discoveryYear: Number(p.DiscoveryYear) || null,
      startYear: Number(p.StartYear1) || null,
      locationAccuracy: place.accuracy ?? (p.LocationAccuracy || null),
      oe12: round(oilY + gasY, 4),
      oil12: round(oilY, 4),
      gas12: round(gasY, 4),
      prodYear: refYear,
      // Angola's blocks share out the country's total: an estimate too. Without a basis the figure is the last 12 months reported
      ...(refYear && !reported && (!anyRep || eitiRep) && { prodBasis: anyRep || !figure ? 'estimate' : figure.oil && figure.oilKbd ? 'capacity' : 'published' }),
      ...(idle && { idleOe: idle.oe, idleYear: idle.year }),
      remainingOe: null,
      recoverableOe: null,
      url: p.Wiki || null,
    };
    fieldFeatures.push(feature(fieldGeometry(place.geometry), props));
    fieldInfo.push({ ...props, licensees: owners.map((o) => ({ company: o.company, share: o.share })), monthly });

    fieldDocs.push({
      npdid: id,
      name,
      note: (reported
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
        : eitiFig
        ? reportedNote(eitiFig, { oil: oilOk ? oilYear : null, oilKbd: p.ProdOil / 0.365, gas: gasOk ? gasYear : null })
        : figure
        ? figureNote(figure, { oil: oilOk ? oilYear : null, gas: gasOk ? gasYear : null })
        : refYear || idle
        ? `Production is Global Energy Monitor's latest annual estimate (oil ${oilOk ? oilYear : '–'}, gas ${gasOk ? gasYear : '–'}) shown as a flat monthly profile – not reported monthly data.${calNote(calFor(p), oilOk ? oilYear : null)}${gasOk && ak?.keys.has(p) ? alaskaGasNote(ak, p.ProdGas / 1000) : ''}${idle ? ` GEM lists the field as ${p.Status}, not as operating: the estimate is shown here and left out of all totals.` : ''}`
        : wrong
        ? 'There is no production figure.'
        : 'No production estimate available from Global Energy Monitor for this unit.') + (wrong?.note ?? '') + place.note,
      description: [],
      images: [],
      reserves: null,
      ...(reservesOf(p.ProjectID) && { reportedReserves: { source: reservesSource, items: reservesOf(p.ProjectID) } }),
      licensees: owners.map((o) => ({ company: o.company, share: o.share, sdfi: null })),
      operators: operator ? [{ company: operator, from: null, to: null }] : [],
      statusHistory: p.Status && p.Status !== 'not found' ? [{ status: p.Status, from: null, to: null }] : [],
      investmentExpected: null,
      production: compactProduction(history),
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
  for (const id of missingFigures(new Set(fieldInfo.map((x) => x.id)), REGION.id)) log(`WARNING fieldFigures.mjs: ${id} is not in the data – renamed?`);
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
  await finishRegion(REGION, write, { fieldFeatures, fieldInfo, refYears, pplFeatures, fclFeatures, aer, anh, rrc, bc, sener, meei, eiti, eitiOil, ptx, st, cal });
}

async function finishRegion(REGION, write, { fieldFeatures, fieldInfo, refYears, pplFeatures, fclFeatures, aer, anh, rrc, bc, sener, meei, eiti, eitiOil, ptx, st, cal }) {
  const stNames = st ? Object.keys(st.plans).join(' and ') : '';

  // not available from these sources
  await write('wellbores.geojson', fc([]));
  await write('licences.geojson', fc([]));
  await write('quadrants.geojson', fc([]));

  // ---- Companies -----------------------------------------------------------
  const published = fieldFeatures.filter((f) => ['capacity', 'published'].includes(f.properties.prodBasis)).length;
  const latestYear = Math.max(...refYears);
  await write(
    'companies.json',
    buildCompanies(fieldInfo, {
      cutoff: String(latestYear),
      note: `Equity production = GEM annual production estimate × ownership share (parent companies as listed by Global Energy Monitor). Reference years differ between fields.${aer ? ' Alberta oil sands: production reported to the Alberta Energy Regulator; GEM lists no owners for the in-situ schemes.' : ''}${ptx ? ' Alberta and Saskatchewan: production reported per battery to Petrinex, owners from GEM; oil sands schemes without a GEM unit list their operator.' : ''}${anh ? ' Colombia: production reported to the ANH, owners from GEM.' : ''}${sener ? ' Mexico: production reported to SENER, owners from GEM.' : ''}${meei ? ' Trinidad and Tobago: production reported per company to the MEEI, spread over each operator\'s fields; owners from GEM.' : ''}${eiti ? ' Angola: the country\'s production spread over its blocks as the EITI reports them; owners from GEM.' : ''}${eitiOil.size ? ' Iraq: oil production per field as reported to the EITI; owners from GEM.' : ''}${rrc ? ' Texas: production reported to the Railroad Commission of Texas, owners from GEM.' : ''}${st ? ` ${stNames}: production reported per well to the state, owners from GEM; fields and pools without a GEM unit list their operators.` : ''}${bc ? ' British Columbia: production reported to the BC Energy Regulator; the BCER publishes operators, not owners, so each operator stands in with its share of the production it operates.' : ''}`,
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
    source: `Global Energy Monitor (GOGET, GOIT, GGIT) · OOGPs platform dataset (Zenodo)${aer ? ' · Alberta Energy Regulator (ST39, ST53)' : ''}${ptx ? ' · Petrinex public data (Alberta and Saskatchewan conventional volumetric data)' : ''}${anh ? ' · Agencia Nacional de Hidrocarburos (producción fiscalizada)' : ''}${sener ? ' · Secretaría de Energía (SENER, producción de hidrocarburos por pozo, datos.gob.mx)' : ''}${meei ? ' · Ministry of Energy and Energy Industries, Trinidad and Tobago (Consolidated Monthly Bulletins)' : ''}${eiti || eitiOil.size ? ' · EITI (Extractive Industries Transparency Initiative) database, production per project' : ''}${rrc ? ' · Railroad Commission of Texas (Production Data Query dump)' : ''}${st ? Object.keys(st.plans).map((s) => ` · ${STATES[s].source}`).join('') : ''}${bc ? ' · BC Energy Regulator (production data, field boundaries on DataBC)' : ''}`,
    licence: `CC BY 4.0${aer ? ' · AER: non-commercial use, AER named as source' : ''}${ptx ? ` · Petrinex: © Government of Alberta, non-commercial use with the Crown copyright acknowledged (${PETRINEX_TERMS})` : ''}${anh ? ' · ANH: non-commercial use, ANH named as source' : ''}${sener ? ' · SENER: CC BY 4.0' : ''}${meei ? ' · MEEI: statistics reproduced with acknowledgement of the source' : ''}${eiti || eitiOil.size ? ' · EITI: open data (EITI Open Data Policy, CC BY 4.0 preferred), EITI named as source' : ''}${rrc ? ' · RRC: public information' : ''}${st?.plans['North Dakota'] ? ` · North Dakota DMR: public information, no warranty (${NDIC_DISCLAIMER})` : ''}${st?.plans['New Mexico'] ? ' · New Mexico OCD: public records, GO-TECH (PRRC, New Mexico Tech) named as source' : ''}${bc ? ` · Contains information licensed under the BC Energy Regulator Open Data Licence (${BCER_LICENCE_URL})` : ''}`,
    fetchedAt: new Date().toISOString(),
    productionCutoff: String(latestYear),
    note: `${aer ? `Alberta's oil sands use the bitumen production reported to the Alberta Energy Regulator, monthly: ${aer.mines.length} mines (ST39, to ${aer.mines[0]?.to}) and ${aer.insitu.size} in-situ schemes (ST53, to ${[...aer.insitu.values()][0]?.to}). ` : ''}${bc ? `British Columbia's fields are the BC Energy Regulator's field areas with their reported monthly production (to ${bc.to}). ` : ''}${ptx ? `Alberta's and Saskatchewan's fields use the production their batteries report monthly to Petrinex (to ${ptx.to}), each battery in the GEM field outline it lies in; ${ptx.schemes.length} oil sands schemes GEM has no unit for are added at their batteries. ` : ''}${anh ? `Colombia uses the production per field reported to the Agencia Nacional de Hidrocarburos, monthly to ${anh.to} (${anh.reported.size} units). ` : ''}${rrc ? `Texas uses the production per lease reported to the Railroad Commission of Texas, monthly to ${rrc.to} (${rrc.reported.size} units; leases outside them are not shown). ` : ''}${st ? Object.entries(st.plans).map(([s, plan]) => `${s} uses the production per well reported to ${STATES[s].short}, monthly to ${plan.to}: in GEM's field × operator units where the operator matches, the rest added per ${STATES[s].unit} at the middle of its wells (${plan.groups.length} ${STATES[s].unit}s). `).join('') : ''}${sener ? `Mexico uses the production per well reported to the Secretaría de Energía, monthly to ${sener.to} (${sener.reported.size} units${sener.months < 12 ? `; ${sener.months} months published so far, scaled to a year` : ''}). ` : ''}${meei ? `Trinidad and Tobago uses the production per company reported to the Ministry of Energy and Energy Industries, monthly to ${meei.to}, spread over each operator's fields (the split between an operator's fields is an approximation). ` : ''}${eiti ? `Angola's ${eiti.scaled ? `crude oil and gas production in ${eiti.totals.year} (EIA)` : `production in ${eiti.year}`} is spread over its blocks in the proportions the EITI reports for ${eiti.year}, and over each block's fields in proportion to GEM's estimates (${eiti.blocks.size} blocks; the split inside a block is an approximation). ` : ''}${eitiOil.size ? `Iraq's oil is the production its fields are reported with to the EITI, each for its latest year (${Math.min(...[...eitiOil.values()].map((f) => f.year))}–${Math.max(...[...eitiOil.values()].map((f) => f.year))}). ` : ''}${aer || bc || anh || rrc || sener || meei || eiti || eitiOil.size || ptx || st ? 'Elsewhere f' : 'F'}ield production is Global Energy Monitor's latest annual estimate per field (reference years ${Math.min(...refYears)}–${latestYear}), not reported monthly data, and covers only the ${counted.filter((f) => f.properties.oe12 > 0).length} fields GEM has estimates for (company assets and development phases GEM also lists inside a field are not counted twice).${cal ? [...cal].map(([country, c]) => calSummary(country, c)).join('') : ''} ${published ? `${published} large field${published === 1 ? '' : 's'} without a usable recent estimate ${published === 1 ? 'uses' : 'use'} a published figure instead (named on the field).` : ''} Platforms are satellite detections without names or operators.`,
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
