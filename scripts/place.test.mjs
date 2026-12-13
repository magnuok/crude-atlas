import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeRows, areaCountries, placeLabel, dataBasis, reservesAvailable, companiesInPlace, metricsFor, officialProduction, fieldCoverage, REPORTED_REGIONS } from '../src/lib/placeCore.mjs';

const no = { id: 'n1', name: 'Troll', country: 'NO', basin: 'north-sea', region: 'no', lon: 3, lat: 60, oe12: 60 };
const gb = { id: 'g1', name: 'Forties', country: 'GB', basin: 'north-sea', region: 'uk', lon: 1, lat: 57, oe12: 5 };

test('placeRows keeps only rows in a country, a basin, a box', () => {
  assert.deepEqual(placeRows([no, gb], { where: 'c:NO' }).map((r) => r.id), ['n1']);
  assert.equal(placeRows([no, gb], { where: 'b:north-sea' }).length, 2);
  assert.deepEqual(placeRows([no, gb], { where: 'view', viewBox: [2, 59, 4, 61] }).map((r) => r.id), ['n1']);
  assert.equal(placeRows([no, gb], { where: 'world' }).length, 2);
});

const five = ['SA', 'US', 'RU', 'NO', 'BR'].map((c, i) => ({ id: c, name: c, country: c, lon: 0, lat: 0, oe12: (5 - i) * 10 }));

test('areaCountries names the top three by production and counts the rest', () => {
  const a = areaCountries([...five, { ...five[4], id: 'x', oe12: 100 }], [-10, -10, 10, 10]);
  assert.deepEqual(a.names, ['BR', 'SA', 'US']);
  assert.equal(a.more, 2);
});

test('areaCountries handles a whole-world box', () => {
  const a = areaCountries([...five, { ...no, lon: 179.9 }, { ...gb, lon: -179.9 }], [-180, -85, 180, 85]);
  assert.equal(a.names.length + a.more, 6); // SA US RU NO BR + GB
});

const ctx = { countryName: (c) => ({ NO: 'Norway', GB: 'United Kingdom', DK: 'Denmark' })[c] ?? c, basinName: (id) => (id === 'north-sea' ? 'North Sea' : id) };

test('placeLabel names world, countries, basins and the map area', () => {
  assert.equal(placeLabel({ where: 'world' }, ctx), 'Whole world');
  assert.equal(placeLabel({ where: 'c:NO' }, ctx), 'Norway');
  assert.equal(placeLabel({ where: 'b:north-sea' }, ctx), 'North Sea');
  assert.equal(placeLabel({ where: 'view' }, { ...ctx, area: { names: ['NO', 'GB', 'DK'], more: 1 } }), 'Map area · Norway, United Kingdom, Denmark +1');
  assert.equal(placeLabel({ where: 'view' }, { ...ctx, area: { names: [], more: 0 } }), 'Map area');
});

const sources = { no: 'Sodir', uk: 'NSTA', me: 'Global Energy Monitor' };

test('dataBasis tells reported data from estimates', () => {
  assert.deepEqual(dataBasis(['no'], sources), { kind: 'reported', text: 'Reported data: Sodir' });
  assert.equal(dataBasis(['no', 'uk'], sources).text, 'Reported data: Sodir, NSTA');
  assert.deepEqual(dataBasis(['me'], sources), { kind: 'estimates', text: 'Estimates (GEM) – not company-reported' });
  assert.deepEqual(dataBasis(['no', 'me'], sources), { kind: 'mixed', text: 'Reported where available, estimates elsewhere' });
  assert.equal(dataBasis([], sources).kind, 'estimates');
  assert.deepEqual(REPORTED_REGIONS, ['no', 'uk', 'dk', 'br', 'gom']);
});

test('reservesAvailable only on the Norwegian shelf', () => {
  assert.equal(reservesAvailable([no, { ...no, id: 'n2' }]), true);
  assert.equal(reservesAvailable([no, gb]), false);
  assert.equal(reservesAvailable([]), false);
});

const A = { id: 'A', name: 'A', short: 'A', equity12: 99, operated12: 50, remainingNet: 20, operatedFields: 1, yearly: [],
  fields: [{ id: 'n1', name: 'Troll', share: 50, operator: true, oe12: 10, hc: 'GAS' }, { id: 'g1', name: 'Forties', share: 100, operator: false, oe12: 4, hc: 'OIL' }] };

test('companiesInPlace uses totals for the world and sums the fields in a place', () => {
  const w = companiesInPlace([A], null);
  assert.equal(w[0].equity, 99);
  assert.equal(w[0].reserves, 20);
  const p = companiesInPlace([A], [no]);
  assert.equal(p[0].equity, 5);
  assert.equal(p[0].operated, 10);
  assert.equal(p[0].n, 1);
  assert.equal(companiesInPlace([A], []).length, 0);
});

test('metricsFor drops reserves outside Norway', () => {
  assert.deepEqual(metricsFor('world', null), ['equity12', 'operated12']);
  assert.deepEqual(metricsFor('c:NO', [no]), ['equity12', 'operated12', 'remainingNet']);
  assert.deepEqual(metricsFor('c:NO', null), ['equity12', 'operated12']);
  // reserves are company totals for the whole shelf: not shown as if they were a basin's or an area's
  assert.deepEqual(metricsFor('b:north-sea', [no]), ['equity12', 'operated12']);
  assert.deepEqual(metricsFor('view', [no, gb]), ['equity12', 'operated12']);
});

const worldE = { code: 'WORL', liquidsKbd: 103000, liquidsYear: 2025, liquids12Kbd: 104000, liquids12To: '2026-08', gasBcm: 4000, gasYear: 2024 };

test('officialProduction: oil from the last 12 months when EIA has them, gas a year, shares of the world', () => {
  const nor = { code: 'NOR', liquidsKbd: 2000, liquidsYear: 2025, liquids12Kbd: 2080, liquids12To: '2026-08', crudeKbd: 1860, crudeYear: 2025, gasBcm: 120, gasYear: 2024 };
  const o = officialProduction(nor, worldE);
  assert.equal(o.oilKbd, 2080);
  assert.equal(o.oilPeriod, '12 months to Aug 2026');
  assert.equal(o.gasBcm, 120);
  assert.equal(o.gasPeriod, '2024');
  assert.equal(o.oilShare, 0.02);
  assert.equal(o.gasShare, 0.03);
  // gas as oil equivalent: 1 bcm = 1 million Sm³ o.e. a year
  assert.equal(Math.round(o.kboed), Math.round(2080 + (120 * 6.2898e3) / 365));
  // what fields measure: crude and condensate (no NGL, biofuels, refinery gain) and gas
  assert.equal(Math.round(o.fieldBasisKboed), Math.round(1860 + (120 * 6.2898e3) / 365));
});

test('officialProduction: the annual figure without monthly data; the world has no share; nothing without figures', () => {
  const o = officialProduction({ code: 'X', liquidsKbd: 50, liquidsYear: 2024 }, worldE);
  assert.equal(o.oilPeriod, '2024');
  assert.equal(o.fieldBasisKboed, 50); // no crude figure: all liquids
  assert.equal(o.gasBcm, null);
  assert.equal(o.gasShare, null);
  assert.equal(officialProduction(worldE, worldE).oilShare, null);
  assert.equal(officialProduction({ code: 'Y' }, worldE), null);
  assert.equal(officialProduction(null, worldE), null);
});

test('fieldCoverage: share of the official total; above it beyond 5 %', () => {
  assert.deepEqual(fieldCoverage(900, 1000), { pct: 90, above: false });
  assert.deepEqual(fieldCoverage(1040, 1000), { pct: 104, above: false });
  assert.deepEqual(fieldCoverage(1200, 1000), { pct: 120, above: true });
  assert.equal(fieldCoverage(10, 0), null);
});
