// Run: node --test scripts/countryEmissions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { emissionsProblems, lastFullYear, readBurning, readOspar, readRankings } from './countryEmissionsCore.mjs';
import { burningRows, burningSum, estimateMt, latestBurning, mt, productionEmissions, reportedNote, reportedRows, worldShare } from '../src/lib/countryEmissions.ts';

// ---- the sources (scripts/countryEmissionsCore.mjs) ----

const HEAD = ['Country', 'ISO 3166-1 alpha-3', 'UN M49', 'Year', 'Total', 'Coal', 'Oil', 'Gas', 'Cement', 'Flaring', 'Other', 'Per Capita'];
const row = (name, iso, year, oil, gas, flaring) => [name, iso, '', String(year), '999', '999', oil, gas, '999', flaring, '', ''];

test('readBurning: oil, gas and flaring per country, a missing value stays null', () => {
  const { world, countries } = readBurning([HEAD,
    row('Norway', 'NOR', 1865, '', '', ''), row('Norway', 'NOR', 1866, '0.0036', '', ''), row('Norway', 'NOR', 1867, '19.78804', '10.799704', '1.375118'),
    row('Kosovo', 'KSV', 1867, '2.6', '', '0'),
    row('International Shipping', 'XIS', 1867, '700', '', ''), row('Kuwaiti Oil Fires', '', 1867, '451', '', '26'),
    row('Global', 'WLD', 1867, '12836.63', '8089.55', '461.96')]);
  assert.deepEqual(countries.get('NOR'), { name: 'Norway', from: 1866, oil: [0.004, 19.788], gas: [null, 10.8], flaring: [null, 1.375] });
  assert.deepEqual([...countries.keys()], ['NOR', 'XKS']); // the EIA's code for Kosovo; no shipping, fires or world
  assert.deepEqual(world, { from: 1867, oil: [12836.63], gas: [8089.55], flaring: [461.96] });
});

test('readBurning: a renamed column stops the build', () => {
  assert.throws(() => readBurning([HEAD.map((h) => (h === 'Flaring' ? 'Flares' : h)), row('Norway', 'NOR', 2025, '1', '1', '1')]), /Flaring/);
});

const OSPAR = [['Table 6: Emissions to air, 2015-2024*'], [null], ['CO2 (in million of tonnes)'], ['Country', 2023, 2024],
  ['Denmark', 0.9623, 1.0718, null], ['Germany', 0.001, 0.001], ['Netherlands', 'NI', 0.930526829], ['Norway', 9.79839, 9.30148], ['United Kingdom', 9.6134, 9.033], ['Total', 21, 20],
  [null], ['NOx (in thousand of tonnes)'], ['Country', 2023, 2024], ['Norway', 33, 31],
  ['CH4 (in thousand of tonnes)'], ['Country', 2023, 2024],
  ['Denmark', 0.2706, 1.8104], ['Netherlands', 3.53349, 3.097], ['Norway', 10.09643, 9.64244], ['United Kingdom', 20.9281, 19.33677]];

test('readOspar: CO₂ (Mt) and methane (kt) of the four countries; NI is missing', () => {
  const m = readOspar(OSPAR);
  assert.deepEqual([...m.keys()].sort(), ['DNK', 'GBR', 'NLD', 'NOR']);
  assert.deepEqual(m.get('NOR'), { from: 2023, co2: [9.798, 9.301], ch4: [10.096, 9.642] });
  assert.deepEqual(m.get('NLD').co2, [null, 0.931]);
});

test('readOspar: a country or a block that is gone, or another unit, stops the build', () => {
  assert.throws(() => readOspar(OSPAR.filter((r) => r[0] !== 'Norway')), /Norway/);
  assert.throws(() => readOspar(OSPAR.slice(0, 14)), /CH4/);
  assert.throws(() => readOspar(OSPAR.map((r) => (r[0] === 'CO2 (in million of tonnes)' ? ['CO2 (in tonnes)'] : r))), /CO2/);
});

test('readRankings: tonnes to Mt', () => {
  assert.deepEqual([...readRankings({ rankings: [{ country: 'NOR', gas: 'co2e_100yr', emissionsQuantity: 45050000 }] })], [['NOR', 45.05]]);
  assert.throws(() => readRankings({ rankings: [] }), /Climate TRACE/);
});

test('lastFullYear: a year counts once its December is in, so a partial year is never shown as a whole one', async () => {
  const answers = { 2026: { rankings: null }, 2025: { rankings: [{ country: 'NOR', emissionsQuantity: 3e6 }] } };
  const december = async (year) => answers[year];
  assert.equal(await lastFullYear(december, 2026, 2021), 2025);
  assert.equal(await lastFullYear(december, 2025, 2021), 2025);
  await assert.rejects(lastFullYear(async () => ({ rankings: null }), 2026, 2021), /Climate TRACE/, 'no year at all');
  await assert.rejects(lastFullYear(async () => ({ countries: [] }), 2026, 2021), /Climate TRACE/, 'another shape');
});

test('emissionsProblems: too few countries and an impossible world total', () => {
  const countries = Array.from({ length: 200 }, (_, i) => ({ code: `C${i}` }));
  const world = { from: 2025, oil: [12837], gas: [8090], flaring: [462] };
  assert.deepEqual(emissionsProblems({ world, countries }), []);
  assert.equal(emissionsProblems({ world, countries: countries.slice(0, 179) }).length, 1);
  assert.equal(emissionsProblems({ world: { ...world, oil: [3.5] }, countries }).length, 1);
});

// ---- the figures the app shows (src/lib/countryEmissions.ts) ----

const NOR = { code: 'NOR', name: 'Norway', from: 2024, oil: [20, 19.788], gas: [11, 10.8], flaring: [1.4, 1.375],
  reported: { from: 2023, co2: [9.798, 9.301], ch4: [10.096, 9.642] }, estimate: { from: 2023, co2e: [43.204, 45.05, 43.092] } };
const file = { world: { from: 2024, oil: [12700, 12836.631], gas: [8000, 8089.549], flaring: [450, 461.96] }, countries: [NOR] };

test('burning: the newest year, its sum per fuel and the share of the world', () => {
  assert.deepEqual(latestBurning(NOR), { year: 2025, oil: 19.788, gas: 10.8, flaring: 1.375 });
  assert.equal(burningSum(latestBurning(NOR)).toFixed(2), '31.96');
  assert.equal(burningSum(latestBurning(NOR), 'gas'), 10.8);
  assert.equal(worldShare(file, NOR).toFixed(4), '0.0015');
});

test('burning: a country without a gas figure', () => {
  const c = { code: 'XXX', name: 'X', from: 2024, oil: [1, 2], gas: [null, null], flaring: [null, 0] };
  assert.equal(latestBurning(c).gas, null);
  assert.equal(burningSum(latestBurning(c)), 2);
  assert.equal(burningSum(latestBurning(c), 'gas'), null);
  assert.equal(mt(null), '–');
});

test('production: reported and estimate for the same year, methane as CO₂e', () => {
  const p = productionEmissions(NOR);
  assert.equal(p.year, 2024);
  assert.equal(p.reported.co2e.toFixed(2), '9.59');
  assert.equal(p.estimate, 45.05);
});

test('production: no estimate for the reported year', () => {
  assert.equal(productionEmissions({ ...NOR, estimate: { from: 2025, co2e: [43] } }).estimate, null);
});

test('production: a year with CO₂ but no methane is not a reported year', () => {
  assert.equal(productionEmissions({ ...NOR, reported: { from: 2023, co2: [9.798, 9.301], ch4: [10.096, null] } }).year, 2023);
});

test('production: only an estimate is the newest one; next to nothing is null', () => {
  const only = { ...NOR, reported: undefined };
  assert.deepEqual(productionEmissions(only), { year: 2025, reported: null, estimate: 43.092 });
  assert.equal(productionEmissions({ ...only, estimate: { from: 2025, co2e: [0.004] } }), null);
  assert.equal(productionEmissions({ ...only, estimate: undefined }), null);
});

test('reportedNote: only for the four countries, by the map’s ISO2', () => {
  assert.equal(reportedNote(file, 'NO'), 'Norway reports 9.6 Mt CO₂e for all its offshore oil and gas in 2024 (OSPAR). Climate TRACE’s estimate for the country is 45 Mt.');
  assert.equal(reportedNote(file, 'US'), null);
});

test('rows for the charts: a year each, missing values kept', () => {
  assert.deepEqual(burningRows({ ...NOR, gas: [null, 10.8] })[0], { year: 2024, oil: 20, gas: null, flaring: 1.4 });
  assert.deepEqual(reportedRows(NOR), [{ year: 2023, co2: 9.798, ch4: 10.096 }, { year: 2024, co2: 9.301, ch4: 9.642 }]);
  assert.deepEqual([burningRows(null), reportedRows({ ...NOR, reported: undefined }), latestBurning(null)], [[], [], null]);
});

test('mt: decimals by size', () => {
  assert.deepEqual([4511.7, 100.2, 19.788, 1.375, 0.42, 0].map(mt), ['4,512', '100', '19.8', '1.4', '0.42', '0']);
});

test('worldShare: null when the world has no figure for that year', () => {
  assert.equal(worldShare({ ...file, world: { from: 2024, oil: [12700], gas: [8000], flaring: [450] } }, NOR), null);
});

test('small and estimated figures: never 0 for something, no decimals an estimate does not have', () => {
  assert.equal(mt(0.002), '< 0.01');
  assert.deepEqual([45.05, 710.08, 3.037, 0.42, null].map(estimateMt), ['45', '710', '3', '0.42', '–']);
});

test('reportedNote: names with an article, and no word of an estimate there is none of', () => {
  const uk = { code: 'GBR', name: 'United Kingdom', from: 2024, oil: [1], gas: [1], flaring: [1], reported: { from: 2024, co2: [9.033], ch4: [19.337] } };
  assert.equal(reportedNote({ ...file, countries: [uk] }, 'UK'), 'The UK reports 9.6 Mt CO₂e for all its offshore oil and gas in 2024 (OSPAR).');
  assert.equal(reportedNote(file, 'UK'), null, 'not in the file');
});
