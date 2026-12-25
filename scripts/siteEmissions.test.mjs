import { test } from 'node:test';
import assert from 'node:assert/strict';
import { againstOspar, combineSites, latestYear, readInventory, readRegister, sitesOf, unlisted } from './siteEmissionsCore.mjs';
import { IGNORE, SITES } from './siteEmissionsList.mjs';
import { britishGrid } from './shapefile.mjs';
import { distKm } from './lib.mjs';
import { emittedTile } from '../shared/emissionsCore.ts';
import { co2ByObject, co2Change, co2Notes, co2Rows, co2Text, co2Unit, lastFigure, mergeEmissions, onTheMap } from '../shared/siteEmissionsCore.ts';
import { describeFeature } from '../shared/previewCore.mjs';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { emissionHover, emissionOpacity, emissionRadius } from '../src/map/emissionCircle.ts';
import { OWN_CREDITS } from '../src/lib/creditsCore.ts';
import { layerToShow } from '../src/app/layerPrefs.ts';

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);

// ---- reading ---------------------------------------------------------------------------------------
const REGISTER = [
  ['Union Registry'], [],
  ['REGISTRY_CODE', 'INSTALLATION_NAME', 'INSTALLATION_IDENTIFIER', 'MAIN_ACTIVITY_TYPE_CODE', 'VERIFIED_EMISSIONS_2025', 'ALLOCATION_2025', 'VERIFIED_EMISSIONS_2024', 'VERIFIED_EMISSIONS_2023', 'VERIFIED_EMISSIONS_2022'],
  ['NO', 'Equinor Energy Gullfaksfeltet', 86, 20, 551845, 1, 536892, 'n/a', 610415],
  ['NO', 'A/S Norske Shell Ormen Lange', 210021, 20, 0, 1, 'Excluded', null, 42716],
  ['NO', 'Norwegian Air Shuttle', 86001, 10, 900000, 1, 900000, 900000, 900000],
  ['SE', 'Preemraff Lysekil', 86, 21, 1400000, 1, 1400000, 1400000, 1400000],
];
const mt = (record, year) => record.years.get(year)?.mt ?? null;

test('EU register: tonnes become Mt, a zero is a figure, "n/a", "Excluded" and blanks are not', () => {
  const r = readRegister(REGISTER);
  const gullfaks = r.get('NO|86');
  assert.equal(gullfaks.name, 'Equinor Energy Gullfaksfeltet');
  assert.equal(gullfaks.sector, '20');
  assert.equal(mt(gullfaks, 2025), 0.551845);
  assert.equal(mt(gullfaks, 2023), null);
  const ormen = r.get('NO|210021');
  assert.equal(mt(ormen, 2025), 0);
  assert.equal(ormen.years.has(2024), false);
  assert.equal(ormen.years.has(2023), false);
  assert.equal(r.has('NO|86001'), false, 'aircraft operators are not sites');
  assert.throws(() => readRegister([['something', 'else']]), /REGISTRY_CODE/);
});

const INVENTORY_HEAD = ['Year', 'PollutantID', 'Pollutant_Name', 'PlantID', 'Site', 'Easting', 'Northing', 'Operator', 'SectorID', 'Sector', 'Emission', 'Unit', 'Country', 'Datatype'];
const EP = 'Oil & gas exploration and production', PETROLEUM = 'Processing & distribution of petroleum products';
const line = (year, id, site, carbon, datatype = 'O', { sector = EP, country = 'Offshore', pollutant = 'Carbon Dioxide as Carbon' } = {}) => [year, 122, pollutant, id, site, 651409.903, 313177.27, 'Someone', 1, sector, carbon, 'tonne', country, datatype];
const INVENTORY = [
  ['Emissions'], INVENTORY_HEAD,
  line(2024, 11426, 'Forties Alpha', 56000),
  line(2023, 11426, 'Forties Alpha', 60000),
  line(2024, 11426, 'Forties Alpha', 9, 'O', { pollutant: 'Methane' }),
  // two lines for one site and year, of the same kind: two sources on it
  line(2024, 1314, 'Barrow', 3000), line(2024, 1314, 'Barrow', 6000),
  // the operator's own figure and a modelled one: the same emissions twice
  line(2023, 422, 'Wareham', 22582, 'O'), line(2023, 422, 'Wareham', 25646, 'M'),
  line(2024, 8051, 'Fawley Refinery', 683291, 'M', { sector: PETROLEUM, country: 'England' }),
  line(2024, 500, 'A power station', 9e6, 'O', { sector: 'Major power producers', country: 'England' }),
];

test('UK inventory: carbon becomes CO₂, lines of one site and year are added, other sectors are left out', () => {
  const r = readInventory(INVENTORY);
  near(mt(r.get('UK|11426'), 2024), 0.205333, 1e-6);
  near(mt(r.get('UK|1314'), 2024), 0.033, 1e-9);
  assert.equal(r.get('UK|11426').offshore, true);
  assert.equal(r.get('UK|8051').offshore, false);
  assert.equal(r.has('UK|500'), false);
  assert.throws(() => readInventory([['x']]), /PlantID/);
});

test('UK inventory: what the operator reported goes before a modelled figure, and a modelled one is marked', () => {
  const r = readInventory(INVENTORY);
  near(mt(r.get('UK|422'), 2023), 0.082801, 1e-6);
  assert.equal(r.get('UK|422').years.get(2023).modelled, false);
  assert.equal(r.get('UK|8051').years.get(2024).modelled, true);
});

test('British National Grid → longitude and latitude (the Ordnance Survey\'s worked example, Caister water tower)', () => {
  const at = britishGrid([651409.903, 313177.27]);
  assert.ok(distKm(at, [1.71605, 52.65798]) < 0.05, String(at));
  assert.deepEqual(readInventory(INVENTORY).get('UK|11426').at, at.map((v) => Math.round(v * 1e4) / 1e4));
});

// ---- sites -----------------------------------------------------------------------------------------
const record = (name, years, more = {}) => ({ name, sector: EP, offshore: true, at: [1, 57], years: new Map(Object.entries(years).map(([y, v]) => [Number(y), typeof v === 'number' ? { mt: v, modelled: false } : v])), ...more });
const modelled = (v) => ({ mt: v, modelled: true });
const UK = new Map([
  ['UK|1', record('Forties Alpha', { 2022: 0.2, 2024: 0.205 })],
  ['UK|2', record('Brent Charlie', { 2021: 0.11, 2022: 0.045, 2023: 0.03 })],
  ['UK|3', record('Shut in', { 2023: 0.01, 2024: 0 })],
  ['UK|4', record('Fawley Refinery', { 2022: 2.64, 2023: modelled(2.48), 2024: modelled(2.51) }, { sector: PETROLEUM, offshore: false, at: [-1.35, 50.83] })],
  ['UK|5', record('Fawley Refinery', { 2022: 0.53, 2024: modelled(0.56) }, { sector: PETROLEUM, offshore: false, at: [-1.35, 50.84] })],
  ['UK|6', record('Bleo Holm', { 2024: 0.104 })],
]);
const LIST = [
  { country: 'UK', no: '1', name: 'Forties Alpha', on: 'uk-facility-a', also: ['uk-facility-b'] },
  { country: 'UK', no: '2', name: 'Brent Charlie', on: 'uk-facility-c' },
  { country: 'UK', no: '3', name: 'Shut in', on: 'uk-facility-d' },
  { country: 'UK', no: ['4', '5'], name: 'Fawley refinery', on: 'ogim-183', land: true, replaces: ['ctrace-1'] },
  { country: 'UK', no: '6', name: 'Bleo Holm' },
];
const PLACES = { 'uk-facility-a': [0.97, 57.73], 'uk-facility-b': [0.98, 57.73], 'uk-facility-c': [1.72, 61.1], 'uk-facility-d': [2, 58], 'ogim-183': [-1.367, 50.833], 'no-field-43686': [2.19, 61.18] };
const place = (id) => PLACES[id] ?? null;
const build = (more = {}) => sitesOf('UK', LIST, UK, { place, previous: [], ...more });
const props = (r, id) => r.features.find((f) => f.properties.id === id)?.properties;

test('the latest year is the last one most sites have a figure for', () => {
  const r = new Map([1, 2, 3, 4].map((n) => [`DK|${n}`, record(`${n}`, n === 1 ? { 2023: 1, 2024: 1, 2025: 1 } : { 2023: 1, 2024: 1 })]));
  assert.equal(latestYear(r.values()), 2024);
});

test('a site: every year from the first, gaps stay gaps, on its platform', () => {
  const r = build();
  assert.deepEqual(r.problems, []);
  assert.deepEqual(props(r, 'uk-emission-1'), {
    id: 'uk-emission-1', kind: 'emission', reported: true, country: 'UK', name: 'Forties Alpha', type: 'Reported CO₂',
    from: 2022, vols: [0.2, null, 0.205], year: 2024, latest: 0.205, on: 'uk-facility-a', also: ['uk-facility-b'],
    credit: 'National Atmospheric Emissions Inventory', url: 'https://naei.energysecurity.gov.uk/data/maps/emissions-point-sources',
  });
  assert.deepEqual(r.features[0].geometry, { type: 'Point', coordinates: [0.97, 57.73] });
});

test('a site without a figure for the latest year has figures but no latest; one that reports 0 says 0', () => {
  const r = build();
  assert.deepEqual([props(r, 'uk-emission-2').vols, props(r, 'uk-emission-2').latest, props(r, 'uk-emission-2').year], [[0.11, 0.045, 0.03], 0, 2024]);
  assert.deepEqual([props(r, 'uk-emission-3').vols, props(r, 'uk-emission-3').latest], [[0.01, 0], 0]);
});

test('several numbers for one plant are added, and a modelled latest year is not called reported', () => {
  const p = props(build(), 'uk-emission-4');
  assert.deepEqual(p.vols, [3.17, 2.48, 3.07]);
  assert.deepEqual(p.modelled, [2023, 2024]);
  assert.equal(p.reported, false);
  assert.equal(p.type, 'Estimated CO₂');
  assert.equal(p.land, true);
  assert.deepEqual(p.replaces, ['ctrace-1']);
});

test('a site without a platform, and a plant on land, are where the inventory puts them', () => {
  const r = build();
  const at = (id) => r.features.find((f) => f.properties.id === id).geometry.coordinates;
  assert.deepEqual(at('uk-emission-6'), [1, 57]);
  assert.equal(props(r, 'uk-emission-6').on, undefined);
  assert.deepEqual(at('uk-emission-4'), [-1.35, 50.83]);
});

test('Norway and Denmark report per field; the figure says what it covers', () => {
  const records = new Map([['NO|86', { name: 'Equinor Energy Gullfaksfeltet', sector: '20', years: new Map([[2025, { mt: 0.55, modelled: false }]]) }]]);
  const r = sitesOf('NO', [{ country: 'NO', no: '86', name: 'Gullfaks', on: 'no-field-43686' }], records, { place, previous: [] });
  const p = props(r, 'no-emission-86');
  assert.equal(p.covers, 'the whole Gullfaks field area');
  assert.equal(p.credit, 'EU emissions trading register');
  assert.equal(p.year, 2025);
});

test('Dutch sites are in the region that holds the Netherlands', () => {
  const records = new Map([['NL|99', { name: 'Shell Nederland Raffinaderij B.V.', sector: '2', years: new Map([[2025, { mt: 4.2, modelled: false }]]) }]]);
  const r = sitesOf('NL', [{ country: 'NL', no: '99', name: 'Pernis refinery', at: [4.37, 51.88], land: true }], records, { place, previous: [] });
  assert.equal(props(r, 'eu-emission-nl-99').covers, undefined);
  assert.deepEqual(r.features[0].geometry.coordinates, [4.37, 51.88]);
});

test('a platform that has left the atlas: the site keeps its last position, without the link, and the build says so', () => {
  const gone = [{ country: 'UK', no: '1', name: 'Forties Alpha', on: 'uk-facility-x', also: ['uk-facility-b', 'uk-facility-y'] }];
  const old = { geometry: { type: 'Point', coordinates: [0.5, 57.5] }, properties: { id: 'uk-emission-1', country: 'UK' } };
  const r = sitesOf('UK', gone, UK, { place, previous: [old] });
  assert.deepEqual(r.features[0].geometry.coordinates, [0.5, 57.5]);
  assert.equal(props(r, 'uk-emission-1').on, undefined);
  assert.deepEqual(props(r, 'uk-emission-1').also, ['uk-facility-b']);
  assert.equal(r.problems.length, 2);
  assert.match(r.problems[0], /Forties Alpha.*uk-facility-x/);
  // never published before: the inventory's own position will do
  assert.deepEqual(sitesOf('UK', gone, UK, { place, previous: [] }).features[0].geometry.coordinates, [1, 57]);
});

test('a listed site that is no longer in the source is reported and keeps what was published', () => {
  const old = { geometry: { type: 'Point', coordinates: [0.5, 57.5] }, properties: { id: 'uk-emission-77', country: 'UK', name: 'Old' } };
  const r = sitesOf('UK', [...LIST, { country: 'UK', no: '77', name: 'Old', on: 'uk-facility-a' }], UK, { place, previous: [old] });
  assert.equal(props(r, 'uk-emission-77').name, 'Old');
  assert.match(r.problems[0], /Old \(77\) is not in the source/);
});

// ---- what the build reports ------------------------------------------------------------------------
test('a site that looks like oil and gas and is on neither list is reported, never shown', () => {
  const records = new Map([
    ['NO|1', { name: 'Equinor Energy Nyfeltet', sector: '20', years: new Map([[2025, { mt: 0.05 }]]) }],
    ['NO|2', { name: 'Oslofjord Varme AS Ahus', sector: '20', years: new Map([[2025, { mt: 0.05 }]]) }],
    ['NO|3', { name: 'Statoil ASA Glitnefeltet', sector: '20', years: new Map([[2014, { mt: 0.05 }]]) }],
    ['NO|4', { name: 'A plain name', sector: '21', years: new Map([[2024, { mt: 1 }]]) }],
    ['NO|5', { name: 'Equinor Energy Listedfeltet', sector: '20', years: new Map([[2025, { mt: 1 }]]) }],
    ['NO|6', { name: 'Ineos gas', sector: '20', years: new Map([[2025, { mt: 1 }]]) }],
  ]);
  const found = unlisted('NO', records, { sites: [{ country: 'NO', no: ['5'] }], ignore: { NO: ['6'] } });
  assert.deepEqual(found.map((s) => /\((\d+)\)/.exec(s)[1]), ['1', '4']);
  const uk = new Map([
    ['UK|1', record('New platform', { 2024: 0.05 })],
    ['UK|2', record('Hatton Compressor Station', { 2024: 0.05 }, { sector: 'Processing & distribution of natural gas' })],
    ['UK|3', record('Tiny', { 2024: 0.0001 })],
  ]);
  assert.deepEqual(unlisted('UK', uk, { sites: [], ignore: {} }).map((s) => /\((\d+)\)/.exec(s)[1]), ['1']);
});

test('the offshore sum is compared with what the country reports to OSPAR for the same year', () => {
  const countries = [{ code: 'NOR', reported: { from: 2023, co2: [9.8, 9.3] } }];
  const site = (vols, more = {}) => ({ properties: { country: 'NO', from: 2023, vols, ...more } });
  assert.equal(againstOspar('NO', [site([5, 5]), site([4, 3.8]), site([1, 9], { land: true })], countries), null);
  assert.match(againstOspar('NO', [site([5, 5])], countries), /5\.0 Mt.*2024.*9\.3 Mt/);
  assert.equal(againstOspar('NL', [{ properties: { country: 'NL', from: 2024, vols: [0.1] } }], [{ code: 'NLD', reported: { from: 2024, co2: [1] } }]), null);
  assert.equal(againstOspar('NO', [site([5, 5])], null), null);
});

test('a country that cannot be read keeps its published sites; a source that lost sites is not believed', () => {
  const site = (country, id) => ({ properties: { country, id } });
  const r = combineSites({ NO: { features: [site('NO', 'n')], problems: [] }, UK: { error: new Error('HTTP 503') } }, [site('UK', 'u1'), site('UK', 'u2')]);
  assert.deepEqual(r.features.map((f) => f.properties.id), ['n', 'u1', 'u2']);
  assert.match(r.problems[0], /^UK: HTTP 503 \(keeps its last published sites\)/);
});

// ---- the list kept by hand -------------------------------------------------------------------------
test('the list: every number once per country, never both listed and ignored, every entry complete', () => {
  const seen = new Set();
  for (const s of SITES) {
    for (const no of [s.no].flat()) {
      assert.equal(typeof no, 'string', `${s.name}: numbers are text`);
      const key = `${s.country}|${no}`;
      assert.ok(!seen.has(key), `${key} is listed twice`);
      assert.ok(!IGNORE[s.country]?.includes(no), `${key} is both listed and ignored`);
      seen.add(key);
    }
    assert.ok(s.name && ['NO', 'UK', 'DK', 'NL'].includes(s.country), JSON.stringify(s));
    assert.ok(s.on || s.country === 'UK' || s.at, `${s.name} has no position`);
    assert.ok(!s.also?.includes(s.on), `${s.name} names one object twice`);
  }
  const replaced = SITES.flatMap((s) => s.replaces ?? []);
  assert.equal(new Set(replaced).size, replaced.length);
});

// ---- on the map, in place of the estimates ---------------------------------------------------------
const estimate = (id, country, more = {}) => ({ geometry: { type: 'Point', coordinates: [0, 0] }, properties: { id, kind: 'emission', country, name: id, from: 2021, vols: [3, 3.1], latest: 3.1, ...more } });
const reportedSite = (id, country, more = {}) => ({ geometry: { type: 'Point', coordinates: [0, 0] }, properties: { id, kind: 'emission', reported: true, country, name: id, from: 2023, vols: [0.5, 0.6, 0.55], year: 2025, latest: 0.55, credit: 'c', url: 'u', ...more } });
const ids = (features) => features.map((f) => f.properties.id);

test('reported sites take the place of the basins of their country and of the refineries they name', () => {
  const estimates = [estimate('ctrace-basin-no', 'NO', { basin: 'North Sea' }), estimate('ctrace-mongstad', 'NO'), estimate('ctrace-slagen', 'NO'), estimate('ctrace-basin-dk', 'DK', { basin: 'North Sea' }), estimate('ctrace-kalundborg', 'DK')];
  const { features, aliases } = mergeEmissions(estimates, [reportedSite('no-emission-92', 'NO', { replaces: ['ctrace-mongstad'] })]);
  assert.deepEqual(ids(features), ['ctrace-slagen', 'ctrace-basin-dk', 'ctrace-kalundborg', 'no-emission-92'], 'Denmark has no reported sites: its estimates stay');
  assert.deepEqual([...aliases], [['ctrace-mongstad', 'no-emission-92']]);
  assert.deepEqual(features.at(-1).properties.estimate, { mt: 3.1, year: 2022 });
  assert.equal(features.at(-1).properties.replaces, undefined);
  assert.deepEqual(ids(mergeEmissions(estimates, []).features), ids(estimates));
});

test('a site is on the map while it has a figure above 0 for its latest year; the estimates always are', () => {
  assert.equal(onTheMap(reportedSite('a', 'NO').properties), true);
  assert.equal(onTheMap(reportedSite('a', 'NO', { latest: 0 }).properties), false);
  assert.equal(onTheMap(estimate('ctrace-slagen', 'NO', { latest: 0 }).properties), true);
});

const FACILITIES = [
  { id: 'no-facility-1', field: 'no-field-1', active: true, surface: true },
  { id: 'no-facility-2', field: 'no-field-1', active: true, surface: false },
  { id: 'no-facility-3', field: 'no-field-1', active: false, surface: true },
  { id: 'no-facility-4', field: 'no-field-2', active: true, surface: true },
  { id: 'uk-facility-a', field: 'uk-field-forties', active: true, surface: true },
  { id: 'uk-facility-b', field: 'uk-field-forties', active: true, surface: true },
  { id: 'uk-facility-c', field: 'uk-field-forties', active: true, surface: true },
];
const co2 = (sites) => co2ByObject(sites.map((f) => f.properties), FACILITIES);
const short = (list) => list?.map((c) => `${c.id}${c.main ? ' main' : ''}`);

test('a figure per field: in full on the field, a line on its platforms and on the other fields it covers', () => {
  const m = co2([reportedSite('no-emission-86', 'NO', { on: 'no-field-1', also: ['no-field-2'], covers: 'the whole area' })]);
  assert.deepEqual(short(m.get('no-field-1')), ['no-emission-86 main']);
  assert.equal(m.get('no-field-1')[0].covers, 'the whole area');
  assert.deepEqual(m.get('no-facility-1'), [{ id: 'no-emission-86', name: 'no-emission-86', on: 'no-field-1', value: 0.55, year: 2025 }]);
  assert.equal(m.has('no-facility-2'), false, 'a subsea template emits nothing');
  assert.equal(m.has('no-facility-3'), false);
  assert.deepEqual(short(m.get('no-field-2')), ['no-emission-86']);
  assert.deepEqual(short(m.get('no-facility-4')), ['no-emission-86']);
});

test('a figure for some platforms of a field is not shown on the others', () => {
  const m = co2([reportedSite('no-emission-89', 'NO', { on: 'no-field-1', platforms: ['no-facility-3'] })]);
  assert.deepEqual([m.has('no-facility-1'), m.has('no-facility-3')], [false, true]);
});

test('a figure per platform: in full on the main one, a line on the others and one per site on the field', () => {
  const m = co2([reportedSite('uk-emission-1', 'UK', { on: 'uk-facility-a', also: ['uk-facility-b'] }), reportedSite('uk-emission-2', 'UK', { on: 'uk-facility-c', reported: false, modelled: [2025] })]);
  assert.deepEqual(short(m.get('uk-facility-a')), ['uk-emission-1 main']);
  assert.deepEqual(short(m.get('uk-facility-b')), ['uk-emission-1']);
  assert.deepEqual(short(m.get('uk-field-forties')), ['uk-emission-1', 'uk-emission-2']);
  assert.equal(m.get('uk-field-forties')[1].estimated, true);
});

test('the last figure of a site, with its own year', () => {
  assert.deepEqual(lastFigure({ from: 2020, vols: [0.1, 0.03, null] }), { value: 0.03, year: 2021 });
  assert.deepEqual(lastFigure({ from: 2020, vols: [0.1, 0] }), { value: 0, year: 2021 });
});

test('CO₂ in words: Mt from a million tonnes, kt below', () => {
  assert.deepEqual([1.485426, 0.5518, 0.0043, 0.000299, 0.00002, 0, 0.99996].map(co2Text), ['1.5 Mt', '552 kt', '4.3 kt', '0.3 kt', '<0.1 kt', '0 kt', '1.0 Mt']);
});

test('a shared site is described with its reported CO₂', () => {
  const p = { ...reportedSite('no-emission-86', 'NO').properties, name: 'Gullfaks' };
  const d = describeFeature(['no-emission-86', 'Gullfaks', 'emission', 'no', [2.19, 61.18], 'NO', 'Reported CO₂ · 550 kt in 2025', 0, 'site-emissions'], p);
  assert.match(d.title, /^Gullfaks – .*Norway/);
  assert.match(d.description, /Reported CO₂ · 550 kt in 2025/i);
});

// ---- the map -----------------------------------------------------------------------------------------
const evaluate = (expr, zoom, properties) => {
  const e = createExpression(expr, 'test');
  assert.equal(e.result, 'success', JSON.stringify(e.value));
  return e.value.evaluateWithoutErrorHandling({ zoom }, { type: 1, properties });
};

test('reported sites are solid, estimated refineries fainter, basins faintest', () => {
  const o = (p) => evaluate(emissionOpacity, 5, p);
  assert.deepEqual([o({ reported: true, latest: 1 }), o({ reported: false, latest: 1 }), o({ latest: 1 }), o({ basin: 'North Sea', latest: 1 })], [0.75, 0.35, 0.35, 0.18]);
});

test('a 0.3 Mt platform is bigger than a 0.05 Mt one from region zoom on; a basin does not grow with it', () => {
  const r = (zoom, p) => evaluate(emissionRadius, zoom, p);
  for (const zoom of [6, 8, 10]) assert.ok(r(zoom, { reported: true, latest: 0.3 }) > r(zoom, { reported: true, latest: 0.05 }) + 0.2, `zoom ${zoom}`);
  assert.ok(r(10, { latest: 5 }) > r(10, { basin: 'Permian', latest: 5 }));
  assert.equal(r(2, { latest: 4 }), r(2, { basin: 'Permian', latest: 4 }));
});

test('hover: reported CO₂ in kt, an estimate says so', () => {
  assert.equal(emissionHover({ reported: true, latest: 0.551845, year: 2025 }), 'Reported CO₂ · 552 kt in 2025');
  assert.equal(emissionHover({ reported: false, latest: 3.07, year: 2024 }), 'CO₂ (estimate) · 3.1 Mt in 2024');
  assert.equal(emissionHover({ latest: 3.12, from: 2021, vols: [3, 3.1, 3.2, 3.12] }), 'Refinery emissions (estimate) · 3.1 Mt CO₂e in 2024');
  assert.equal(emissionHover({ basin: 'Permian', latest: 12, from: 2021, vols: [12] }), 'Basin emissions (estimate) · 12.0 Mt CO₂e in 2021');
});

test('a site opens on the emissions layer', () => assert.equal(layerToShow({ kind: 'emission' }, { storage: false }), 'emissions'));

// ---- the fact box -------------------------------------------------------------------------------------
test('the chart has a row per year up to the latest; a year without a figure stays empty, a reported 0 is 0', () => {
  assert.deepEqual(co2Rows({ from: 2021, vols: [0.1, null, 0], year: 2025 }), [2021, 2022, 2023, 2024, 2025].map((y, i) => ({ year: String(y), v: [0.1, null, 0, null, null][i] })));
});

test('the chart counts in kt until a year reaches a million tonnes', () => {
  assert.deepEqual([co2Unit([0.55, null]), co2Unit([0.9, 1.4]), co2Unit([0])], ['kt', 'Mt', 'kt']);
});

test('change against the year before; none after a gap or a 0', () => {
  assert.equal(Math.round(co2Change({ from: 2023, vols: [0.5, 0.536892, 0.551845] })), 3);
  assert.equal(co2Change({ from: 2023, vols: [0.5, null, 0.55] }), null);
  assert.equal(co2Change({ from: 2023, vols: [0.5, 0, 0.55] }), null);
  assert.equal(co2Change({ from: 2025, vols: [0.55] }), null);
  assert.equal(Math.round(co2Change({ from: 2022, vols: [0.5, 0.4, null] })), -20);
});

const site = (more) => ({ ...reportedSite('no-emission-86', 'NO').properties, ...more });
test('who says so: the register is checked, the UK inventory is not, and its modelled years are named', () => {
  assert.deepEqual(co2Notes(site({ covers: 'the whole Gullfaks field area' })), ['Reported by the operator and checked. CO₂ only, without methane. Covers the whole Gullfaks field area.']);
  assert.deepEqual(co2Notes(site({ country: 'UK' })), ['Reported by the operator. CO₂ only, without methane.']);
  assert.deepEqual(co2Notes(site({ country: 'UK', reported: false, modelled: [2023, 2024, 2025] })), ['The UK inventory estimates the figures for 2023–2025, wholly or partly. CO₂ only, without methane.']);
  assert.match(co2Notes(site({ country: 'UK', from: 2020, vols: [1, 1, 1, 1, 1, 1], modelled: [2023, 2025] }))[0], /^Reported by the operator, except for 2023 and 2025, which the UK inventory estimates wholly or partly\./);
});

test('the fact box says when the latest year has no figure, and what Climate TRACE estimates for a refinery', () => {
  assert.equal(co2Notes(site({ vols: [0.1, 0.2], year: 2025, latest: 0 }))[1], 'No figure for 2025.');
  assert.equal(co2Notes(site({ estimate: { mt: 3.12, year: 2024 } }))[1], 'Climate TRACE’s estimate for 2024 is 3.1 Mt CO₂e, with methane.');
});

test('About the data credits both sources of CO₂ per site', () => {
  assert.deepEqual(OWN_CREDITS['site-emissions'].map((c) => [c.name, c.licence]), [['European Commission, Union Registry', 'CC BY 4.0'], ['UK National Atmospheric Emissions Inventory', 'OGL v3']]);
});

// ---- from the final review ----------------------------------------------------------------------------
test('an edition that lacks many sites does not move the latest year', () => {
  const records = (n, late) => new Map(Array.from({ length: n }, (_, i) => [`NO|${i}`, record(`${i}`, i < late ? { 2024: 1, 2025: 1 } : { 2024: 1 })])).values();
  assert.deepEqual([latestYear(records(55, 29)), latestYear(records(55, 48)), latestYear(records(55, 51)), latestYear(records(10, 9))], [2024, 2024, 2025, 2025]);
});

test('a large site that loses its figure in the latest year is reported', () => {
  const list = Array.from({ length: 12 }, (_, i) => ({ country: 'DK', no: `${i}`, name: `Site ${i}`, at: [5, 55] }));
  const records = new Map(list.map((s, i) => [`DK|${s.no}`, record(s.name, i ? { 2024: 0.1, 2025: 0.1 } : { 2024: 0.3 })]));
  assert.deepEqual(sitesOf('DK', list, records, { place: () => null, previous: [] }).problems, ['Site 0 has no figure for 2025, 0.300 Mt the year before']);
  const seen = (year) => sitesOf('DK', list.map((s, i) => (i ? s : { ...s, noFigure: year })), records, { place: () => null, previous: [] }).problems;
  assert.deepEqual(seen(2025), [], 'looked at by a person');
  assert.equal(seen(2024).length, 1, 'looked at for another year');
});

test('the panel total uses kt below a million tonnes, never 0 for something', () => {
  assert.deepEqual([0.0253, 0.7, 4.62, 5434.1, 0].map(emittedTile), [{ v: '25', unit: 'kt' }, { v: '700', unit: 'kt' }, { v: '4.6', unit: 'Mt' }, { v: '5,434', unit: 'Mt' }, { v: '–', unit: 'Mt' }]);
});

test('wind turbines and landfalls have no part in a figure for a field', () => {
  const m = co2ByObject([reportedSite('no-emission-85', 'NO', { on: 'no-field-1' }).properties], [
    { id: 'turbine', field: 'no-field-1', active: true, surface: true, category: 'wind' },
    { id: 'landfall', field: 'no-field-1', active: true, surface: true, category: 'landfall' },
    { id: 'platform', field: 'no-field-1', active: true, surface: true, category: 'fixed' },
  ]);
  assert.deepEqual([...m.keys()], ['no-field-1', 'platform']);
});

test('a basin that gave way is remembered, for saved links', () => {
  const { gone } = mergeEmissions([estimate('ctrace-basin-no', 'NO', { basin: 'North Sea' }), estimate('ctrace-slagen', 'NO')], [reportedSite('no-emission-92', 'NO')]);
  assert.deepEqual(ids(gone), ['ctrace-basin-no']);
});

test('an estimate says so while its years are still loading', () => {
  assert.match(co2Notes(site({ country: 'UK', reported: false }))[0], /^The UK inventory estimates the figure for 2025, wholly or partly\./);
});
