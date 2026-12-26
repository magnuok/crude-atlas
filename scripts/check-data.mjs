#!/usr/bin/env node
/**
 * Checks the built data as a whole before it is published (after `npm run data:tiles`):
 *  - production of the world and of every producing country against EIA (countries.json), with the known
 *    deviations accepted in scripts/data-check-baseline.json, each with its reason;
 *  - look-alike producing fields that may be one production listed twice (new sources, renamed units);
 *  - fields that may be counted inside a project, complex or block of the same operator (projects GEM adds, or
 *    fields that get their first estimate);
 *  - curated overlaps (scripts/overlaps.mjs) whose ids are gone;
 *  - fields with production but no country;
 *  - refinery capacity per country against an approximate reference, capacities no plant has, companies with more
 *    production in a country than the country has, owners' shares above 100 %;
 * Writes the report to stdout, to the GitHub Actions job summary (when run there) and to
 * public/data/check.json. Exits 1 on errors, so the workflow does not publish – unless --force.
 *
 *   node scripts/check-data.mjs [--data public/data] [--force]
 *   node scripts/check-data.mjs --reviews   the last check's findings to review: exits 1 when there are any (the
 *                                           workflow's last step, after the publish)
 */
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { checkBasis, checkCompanyCountries, checkCountries, checkDuplicates, checkFacilityCaps, checkOfficialWorld, checkRefineries, checkIdle, checkParts, checkShares, splitCompanies, checkWholes, checkWorld, countryTotals, duplicateCandidates, errorsIn, mboed, referenceTotals, report, wholeCandidates } from './checkCore.mjs';
import { ISO3 } from '../shared/iso3166.mjs';
import { missingOverlaps } from './overlaps.mjs';
import { farFromNamesakes } from './fieldPositions.mjs';
import { KEPT } from './gemPlaces.mjs';
import { groupOf } from '../shared/companyGroups.ts';
import { FIELD_EXTENT, dataBasis, officialProduction } from '../shared/placeCore.ts';
import { SOURCES } from './sources.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const DATA = path.resolve(opt('--data') ?? 'public/data');
const FORCE = args.includes('--force');
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
if (args.includes('--reviews')) {
  const { findings: last } = await readJson(path.join(DATA, 'check.json'));
  const open = last.filter((f) => f.level === 'review');
  for (const f of open) console.log(`::error title=Possibly counted twice::${f.text}`);
  process.exit(open.length ? 1 : 0);
}
// regions from an authority's own field register (Sodir, NSTA, ANP …): two of their fields are never one field
const registers = Object.values(SOURCES).filter((s) => s.kind === 'region' && !s.script.includes('fetch-gem')).flatMap((s) => s.outputs);

const baseline = await readJson(new URL('./data-check-baseline.json', import.meta.url));
const index = await readJson(path.join(DATA, 'tiles/index.json'));
const browse = await readJson(path.join(DATA, 'tiles/lookup/browse.json'));
const cols = browse.cols.fields;
const rows = browse.fields.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
const energy = await readJson(path.join(DATA, 'countries.json'));
const reference = energy.countries;

// every field id (parts of other fields too – the browse rows leave those out) and the estimates' years
const ids = new Set();
const countryOf = new Map(); // field id → country (parts of other fields too: companies list them)
const positions = { fields: [], sites: [], reviewed: KEPT };
let stale = 0, counted = 0;
const listed = new Map(rows.map((r) => [r.id, r]));
for (const region of index.regions) {
  const records = await readJson(path.join(DATA, 'tiles/lookup', `${region}.json`)).catch(() => []);
  for (const { p, b } of records) {
    if (b && p?.kind === 'field') positions.fields.push({ id: p.id, name: p.name, country: p.country, box: b });
    if (b && (p?.kind === 'facility' || p?.kind === 'flare')) positions.sites.push({ name: p.name, country: p.country, box: b });
    if (p?.kind !== 'field') continue;
    ids.add(p.id);
    countryOf.set(p.id, p.country);
    if (!listed.has(p.id) || !(Number(p.oe12) > 0)) continue;
    // what the browse rows leave out and wholeCandidates needs
    Object.assign(listed.get(p.id), { fullName: p.fullName, operator: p.operator, oil12: p.oil12, gas12: p.gas12 });
    counted += Number(p.oe12);
    if (p.prodYear && p.prodYear <= baseline.staleYear) stale += Number(p.oe12);
  }
}

const ours = countryTotals(rows);
const ref = referenceTotals(reference);
const have = [...ours.values()].reduce((s, t) => s + t.mboed, 0);
const want = [...ref.values()].reduce((s, t) => s + t.mboed, 0);
const producing = rows.filter((r) => Number(r.oe12) > 0);
// facilities (browse rows: active plants with their capacity in kb/d)
const fcols = browse.cols.facilities;
const facilities = browse.facilities.map((r) => Object.fromEntries(fcols.map((c, i) => [c, r[i]])));

// companies: equity per country (kboe/d) against the country's official production; owners' shares per field
const iso2Of = new Map(Object.entries(ISO3).map(([iso2, iso3]) => [iso3, iso2]));
const officialKboed = new Map();
for (const e of reference) {
  const o = officialProduction(e, energy.world);
  if (o && iso2Of.has(e.code)) officialKboed.set(iso2Of.get(e.code), o.kboed);
}
const companyFiles = [];
const perRegion = []; // a field and its parts are in the same region
for (const region of index.regions) {
  const fields = await readJson(path.join(DATA, region, 'fields.geojson')).catch(() => null);
  if (fields) perRegion.push(...checkParts(fields.features.map((f) => f.properties)), ...checkIdle(fields.features.map((f) => f.properties)), ...checkBasis(region, fields.features.map((f) => f.properties), dataBasis([region], {}).kind));
  const file = await readJson(path.join(DATA, region, 'companies.json')).catch(() => null);
  if (file) companyFiles.push(...file.companies);
}
const groups = new Map();
for (const c of companyFiles) {
  const g = groupOf(c.name);
  if (!g.id) continue;
  const t = groups.get(g.id) ?? { name: g.name, byCountry: new Map() };
  for (const f of c.fields) {
    const cc = countryOf.get(f.id);
    if (!cc || !ids.has(f.id)) continue;
    t.byCountry.set(cc, (t.byCountry.get(cc) ?? 0) + mboed((f.oe12 * f.share) / 100) * 1000);
  }
  groups.set(g.id, t);
}

const findings = [
  ...checkWorld(have, want, baseline.world),
  ...checkOfficialWorld(energy.world),
  ...producing.filter((r) => !r.country).map((r) => ({ level: 'error', code: 'no-country', text: `${r.name} (${r.id}) produces but has no country` })),
  // the app takes a map that shows FIELD_EXTENT for the whole world: a field outside it would be left out unnoticed
  ...producing.filter((r) => r.lon < FIELD_EXTENT[0] || r.lat < FIELD_EXTENT[1] || r.lon > FIELD_EXTENT[2] || r.lat > FIELD_EXTENT[3]).map((r) => ({ level: 'error', code: 'outside-extent', text: `${r.name} (${r.id}) lies outside FIELD_EXTENT (shared/placeCore.ts): widen it` })),
  ...rows.filter((r) => r.oe12 != null && !(Number(r.oe12) >= 0)).map((r) => ({ level: 'error', code: 'bad-number', text: `${r.name} (${r.id}): production ${r.oe12}` })),
  ...checkCountries(ours, ref, baseline),
  ...checkDuplicates(duplicateCandidates(rows, { reviewed: baseline.distinct, registers }), { errorKboed: baseline.duplicateErrorKboed }),
  ...checkWholes(wholeCandidates(producing.filter((r) => !registers.includes(r.region)), { separate: baseline.separate, reviewed: baseline.distinct, allocated: Object.keys(baseline.allocated ?? {}) }), { reviewKboed: baseline.duplicateErrorKboed }),
  ...checkRefineries(facilities, baseline.refineries),
  ...checkFacilityCaps(facilities),
  ...checkCompanyCountries([...groups.values()], officialKboed, { max: baseline.companyMax, known: new Map(Object.entries(baseline.countries).filter(([iso3]) => iso2Of.has(iso3)).map(([iso3, k]) => [iso2Of.get(iso3), k.why])) }),
  ...checkShares(companyFiles),
  ...perRegion,
  ...splitCompanies(companyFiles, new Map(rows.map((r) => [r.id, r.operator])), { apart: baseline.apart }),
  ...(index.feedProblems ?? []).map((text) => ({ level: 'warning', code: 'plant-fields', text: `Fields of a plant: ${text} – review scripts/plantFeedsList.mjs` })),
  // the USA: creeks and towns of one name in many states; the fields there are placed by the states
  ...farFromNamesakes(positions, { skip: ['US'] }).map((f) => ({ level: 'warning', code: 'far-from-namesake', text: `${f.name} (${f.id}) lies ${f.km} km from “${f.site}” (${f.at.map((v) => v.toFixed(3)).join(', ')}) – review scripts/gemPlaces.mjs` })),
  ...missingOverlaps(ids).map((o) => ({ level: 'warning', code: 'overlap-gone', text: `Curated overlap ${o.part} → ${o.of} no longer matches the data (renamed upstream?) – review scripts/overlaps.mjs` })),
];
const totals = {
  world: `World: ${have.toFixed(1)} Mboe/d from ${producing.length} producing fields in ${ours.size} countries; reference (EIA) ${want.toFixed(1)} Mboe/d`,
  official: energy.world?.liquidsKbd ? `Official (EIA), shown in the panel: ${((energy.world.liquids12Kbd ?? energy.world.liquidsKbd) / 1000).toFixed(1)} Mb/d oil and other liquids (${energy.world.liquids12To ?? energy.world.liquidsYear}), ${Math.round(energy.world.gasBcm)} bcm dry gas (${energy.world.gasYear})` : 'Official (EIA): no world volumes',
  stale: `Estimates from ${baseline.staleYear} or earlier: ${mboed(stale).toFixed(1)} Mboe/d (${((stale / (counted || 1)) * 100).toFixed(0)} % of the total)`,
};

const md = report(findings, totals);
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
await writeFile(path.join(DATA, 'check.json'), JSON.stringify({ generatedAt: new Date().toISOString(), version: index.version, totals, findings }, null, 1));

const errors = errorsIn(findings);
if (errors && !FORCE) {
  console.error(`\n${errors} error(s): not published. Fix the data, accept a known deviation in scripts/data-check-baseline.json, or re-run with --force.`);
  process.exit(1);
}
