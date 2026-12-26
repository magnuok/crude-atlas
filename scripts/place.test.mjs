import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeRows, areaCountries, placeLabel, dataBasis, reservesAvailable, companiesInPlace, companyPeriod, fieldPeriod, metricsFor, officialProduction, fieldCoverage, REPORTED_REGIONS, isWorldView, viewPlace, viewTotals, coverageText, countryRatios, deviatingCountries, deviationText, oilText, gasText, oeText, oeRow } from '../shared/placeCore.ts';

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

test('areaCountries leaves out countries without production, unless there are only those', () => {
  const idle = { ...gb, id: 'idle', oe12: 0 };
  assert.deepEqual(areaCountries([no, idle], [-10, 50, 10, 70]), { names: ['NO'], more: 0 });
  assert.deepEqual(areaCountries([idle], [-10, 50, 10, 70]), { names: ['GB'], more: 0 });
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
  assert.deepEqual(REPORTED_REGIONS, ['no', 'uk', 'dk', 'br', 'gom', 'nfl']);
  for (const region of ['ca', 'mx', 'sa', 'us']) assert.equal(dataBasis([region], sources).kind, 'mixed', 'GEM’s fields with the regulators’ production')
});

test('the period behind a place’s field numbers', () => {
  assert.deepEqual(fieldPeriod('reported'), { note: 'last 12 months', text: 'last 12 months of production' });
  assert.deepEqual(fieldPeriod('estimates'), { note: 'latest estimates', text: 'the latest estimate of each field’s production' });
  assert.deepEqual(fieldPeriod('mixed'), { note: 'last 12 months or latest estimate', text: 'each field’s last 12 months of production, or its latest estimate' });
});

test('companyPeriod: twelve months only where production is reported', () => {
  assert.equal(companyPeriod('reported'), 'Last 12 months of reported production.');
  for (const kind of ['mixed', 'estimates']) {
    assert.equal(companyPeriod(kind), 'The last 12 months, or the latest year with figures, depending on the field. Where owners are not published, as in British Columbia, the operators stand in for them.');
  }
  assert.doesNotMatch(companyPeriod('mixed', false), /stand in/, 'ownership does not matter for operated production');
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

test('a map that shows every field is the whole world, not a map area', () => {
  assert.equal(isWorldView([-200, -80, 200, 84]), true);
  assert.equal(isWorldView([-175, -60, 180, 80]), true);
  assert.equal(isWorldView([185, -60, 541, 80]), true); // another copy of the world
  assert.equal(isWorldView([-200, -40, 200, 84]), false); // the south is cut off
  assert.equal(isWorldView([-120, -80, 180, 84]), false); // Alaska is cut off
  assert.equal(isWorldView(null), false);
  assert.deepEqual(viewPlace([-200, -80, 200, 84]), { where: 'world' });
  assert.deepEqual(viewPlace([-200, -80, 200, 84], true).where, 'view'); // only some countries are shown
  assert.deepEqual(viewPlace([2, 59, 4, 61]), { where: 'view', viewBox: [2, 59, 4, 61] });
});

test('the status line counts the same fields and production as the panel for the same map area', () => {
  const box = [-10, 50, 10, 70];
  const rows = [no, gb, { ...gb, id: 'g2', oe12: 0.01 }, { ...gb, id: 'g3', oe12: 0 }, { ...no, id: 'far', lon: 100 }];
  const panel = placeRows(rows, { where: 'view', viewBox: box }).filter((r) => r.oe12 > 0);
  const t = viewTotals(rows, box);
  assert.equal(t.producing, panel.length);
  assert.equal(t.oe12, panel.reduce((s, r) => s + r.oe12, 0));
  assert.deepEqual(viewTotals(rows, box, { country: 'NO' }), { producing: 1, oe12: 60 });
  assert.deepEqual(viewTotals(rows, box, { countries: ['NO'] }), { producing: 1, oe12: 60 });
  assert.deepEqual(viewTotals(rows, box, { shares: { n1: 50 } }), { producing: 1, oe12: 30 });
});

test('the check names the countries whose fields are far from the official figure', () => {
  const k = 6289.8 / 365;
  const rows = [{ country: 'IR', oe12: 130 }, { country: 'SA', oe12: 105 }, { country: 'CA', oe12: 60 }, { country: 'AO', oe12: 2 }];
  const ratios = countryRatios(rows, new Map([['IR', 100 * k], ['SA', 100 * k], ['CA', 100 * k], ['AO', 1 * k]]));
  const off = deviatingCountries(rows, ratios);
  assert.deepEqual(off, [{ code: 'IR', pct: 30 }, { code: 'CA', pct: -40 }]); // Angola is under 5 % of the place
  assert.equal(deviationText(off, (c) => c), 'Against official national figures the field numbers are high for IR (+30 %) and low for CA (−40 %).');
  assert.equal(deviationText([], (c) => c), '');
});

test('coverage says when the fields add up to more than the official total', () => {
  assert.match(coverageText(970, { fieldBasisKboed: 1000 }), /^ – 97 % of the official 1\.0 Mboe\/d of crude, condensate and gas$/);
  assert.match(coverageText(2130, { fieldBasisKboed: 1000 }), /213 % .*too high/);
  assert.equal(coverageText(5, null), '');
  assert.equal(oilText(103620.9), '103.6 Mb/d');
  assert.equal(gasText(4269.757), '4,270 bcm/yr');
});

test('a figure on its own: Mboe/d from a million a day, always with the same decimals', () => {
  assert.deepEqual([167012, 99950, 99949, 11474, 4996, 1000, 999.5].map(oeText), ['167 Mboe/d', '100 Mboe/d', '99.9 Mboe/d', '11.5 Mboe/d', '5.0 Mboe/d', '1.0 Mboe/d', '1.0 Mboe/d']);
  assert.deepEqual([999.4, 665.2, 12.3, 9.96, 4.26, 0.04, 0].map(oeText), ['999 kboe/d', '665 kboe/d', '12 kboe/d', '10 kboe/d', '4.3 kboe/d', '<0.1 kboe/d', '0 kboe/d']);
});

test('a row of a list is always in kboe/d, so that rows can be compared', () => {
  assert.deepEqual([11069, 3273.4, 339, 4.26].map(oeRow), ['11,069 kboe/d', '3,273 kboe/d', '339 kboe/d', '4.3 kboe/d']);
});
