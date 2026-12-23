// Run: node --test scripts/countryEmissions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { emissionsProblems, readBurning, readOspar, readRankings } from './countryEmissionsCore.mjs';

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

test('emissionsProblems: too few countries and an impossible world total', () => {
  const countries = Array.from({ length: 200 }, (_, i) => ({ code: `C${i}` }));
  const world = { from: 2025, oil: [12837], gas: [8090], flaring: [462] };
  assert.deepEqual(emissionsProblems({ world, countries }), []);
  assert.equal(emissionsProblems({ world, countries: countries.slice(0, 179) }).length, 1);
  assert.equal(emissionsProblems({ world: { ...world, oil: [3.5] }, countries }).length, 1);
});
