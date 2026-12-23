import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companyCountries, countryReport, historyOf, iso3Of, parseReportKey, peakYear, reportLead } from '../src/lib/reportCore.ts';

const field = (id, oe12, extra = {}) => ({ id, name: id.toUpperCase(), country: 'NO', basin: 'northsea', op: 'Equinor', hc: 'OIL', oe12, start: 2000, disc: 1990, ...extra });

test('a country report ranks fields, operators and basins by share of production', () => {
  const fields = [
    field('troll', 60, { op: 'Equinor', basin: 'northsea', start: 1996 }),
    field('ekofisk', 30, { op: 'ConocoPhillips', basin: 'northsea', start: 1971 }),
    field('aasta', 10, { op: 'Equinor', basin: 'norwegiansea', start: 2024 }),
    field('frigg', 0, { start: 1977, status: 'Shut down' }),
  ];
  const r = countryReport(fields, [], { year: 2026 });
  assert.equal(r.total, 100);
  assert.equal(r.producing, 3);
  assert.equal(r.notProducing, 1);
  assert.deepEqual(r.fields.map((f) => [f.id, f.share]), [['troll', 0.6], ['ekofisk', 0.3], ['aasta', 0.1]]);
  assert.deepEqual(r.operators.map((o) => [o.name, o.v, o.share, o.fields]), [['Equinor', 70, 0.7, 2], ['ConocoPhillips', 30, 0.3, 1]]);
  assert.deepEqual(r.basins.map((b) => [b.id, b.share]), [['northsea', 0.9], ['norwegiansea', 0.1]]);
  assert.equal(r.oldest.id, 'ekofisk');
  assert.equal(r.newest.id, 'aasta');
  assert.deepEqual(r.recent.map((f) => f.id), ['aasta']);
});

test('the oldest and newest only count producing fields with a start year; recent is the last 5 years', () => {
  const fields = [field('a', 5, { start: null }), field('b', 5, { start: 2022 }), field('c', 5, { start: 2021 }), field('d', 0, { start: 1900 })];
  const r = countryReport(fields, [], { year: 2026 });
  assert.equal(r.oldest.id, 'c');
  assert.equal(r.newest.id, 'b');
  assert.deepEqual(r.recent.map((f) => f.id), ['b']);
});

test('the latest discovery is the newest of the fields and the discoveries', () => {
  const fields = [field('a', 5, { disc: 2010 }), field('b', 5, { disc: 2015 })];
  const discoveries = [{ id: 'd1', name: 'D1', country: 'NO', disc: 2024 }, { id: 'd2', name: 'D2', country: 'NO', disc: 2019 }];
  assert.equal(countryReport(fields, discoveries, { year: 2026 }).latestDiscovery.id, 'd1');
  assert.equal(countryReport(fields, [], { year: 2026 }).latestDiscovery.id, 'b');
});

test('an empty country gives an empty report', () => {
  const r = countryReport([], [], { year: 2026 });
  assert.equal(r.total, 0);
  assert.equal(r.producing, 0);
  assert.deepEqual(r.fields, []);
  assert.equal(r.oldest, null);
  assert.equal(r.newest, null);
  assert.equal(r.latestDiscovery, null);
});

test('history rows start at the first year with production', () => {
  const s = { code: 'NOR', name: 'Norway', from: 1970, oil: [0, null, 1, 2], gas: [0, 0, 0.5, 3] };
  assert.deepEqual(historyOf(s), [{ year: 1972, oil: 1, gas: 0.5 }, { year: 1973, oil: 2, gas: 3 }]);
  assert.deepEqual(historyOf(null), []);
});

test('the peak year is the year with the most oil and gas together', () => {
  const rows = [{ year: 2000, oil: 10, gas: 1 }, { year: 2004, oil: 8, gas: 6 }, { year: 2010, oil: 5, gas: 5 }];
  assert.deepEqual(peakYear(rows), { year: 2004, twh: 14 });
  assert.equal(peakYear([]), null);
});

test('the lead names the size, the largest field and the main operator', () => {
  const fields = [field('troll', 60, { name: 'Troll' }), field('ekofisk', 40, { name: 'Ekofisk', op: 'ConocoPhillips' })];
  const r = countryReport(fields, [], { year: 2026 });
  assert.equal(
    reportLead('Norway', r, 4012),
    'Norway produces about 4.0 Mboe/d of oil and gas from 2 producing fields in the data. Troll is the largest, and Equinor operates 60 % of the production.',
  );
  const one = countryReport([field('x', 1, { name: 'X', op: '' })], [], { year: 2026 });
  assert.equal(reportLead('Narnia', one, 12.3), 'Narnia produces about 12 kboe/d of oil and gas from 1 producing field in the data. X is the largest.');
  assert.equal(reportLead('Nowhere', countryReport([], [], { year: 2026 }), 0), 'Nowhere has no producing fields in the data.');
});

test('the lead groups thousands and leaves out an operator with a small share', () => {
  const fields = Array.from({ length: 1730 }, (_, i) => field(`f${i}`, i === 0 ? 100 : 1, { name: i === 0 ? 'Spraberry' : `F${i}`, op: i < 5 ? 'Small Co' : '' }));
  const r = countryReport(fields, [], { year: 2026 });
  assert.equal(reportLead('United States', r, 33000), 'United States produces about 33 Mboe/d of oil and gas from 1,730 producing fields in the data. Spraberry is the largest.');
});

test('a report key is a country (ISO2) or a basin', () => {
  assert.deepEqual(parseReportKey('NO'), { kind: 'country', id: 'NO' });
  assert.deepEqual(parseReportKey('b:north-sea'), { kind: 'basin', id: 'north-sea' });
  assert.equal(parseReportKey('no'), null);
  assert.equal(parseReportKey('c:NO'), null);
  assert.equal(parseReportKey(null), null);
});

test('a report ranks the countries by share too (a basin across borders)', () => {
  const fields = [field('a', 30, { country: 'NO' }), field('b', 70, { country: 'GB' }), field('c', 0, { country: 'DK' })];
  assert.deepEqual(countryReport(fields, [], { year: 2026 }).countries.map((c) => [c.code, c.share, c.fields]), [['GB', 0.7, 1], ['NO', 0.3, 1]]);
});

test('the lead gives the official production when there is one', () => {
  const r = countryReport([field('g', 60, { name: 'Girassol', op: '' })], [], { year: 2026 });
  const official = { oilKbd: 1050, gasBcm: 5.4 };
  assert.equal(reportLead('Angola', r, 2464, official), 'Angola produces 1.1 Mb/d of oil and 5.4 bcm/yr of gas. The data has 1 producing field there: Girassol is the largest.');
  assert.equal(reportLead('Chad', countryReport([], [], { year: 2026 }), 0, { oilKbd: 140, gasBcm: null }), 'Chad produces 140 kb/d of oil. The data has no producing fields there.');
});

test("a company's countries by its equity production", () => {
  const c = { fields: [{ id: 'a', oe12: 10, share: 50 }, { id: 'b', oe12: 30, share: 50 }, { id: 'c', oe12: 5, share: 0 }, { id: 'x', oe12: 5, share: 100 }] };
  assert.deepEqual(companyCountries(c, new Map([['a', 'NO'], ['b', 'BR'], ['c', 'US']])), [{ code: 'BR', v: 15, fields: 1, share: 0.75 }, { code: 'NO', v: 5, fields: 1, share: 0.25 }]);
});

test('iso3Of: the app\'s own pairs first, else the country with that name', () => {
  const pairs = new Map([['GBR', 'UK'], ['NOR', 'NO']]);
  const countries = [{ code: 'SSD', name: 'South Sudan' }, { code: 'SDN', name: 'Sudan' }, { code: 'NOR', name: 'Norway' }];
  assert.equal(iso3Of('UK', 'United Kingdom', pairs, countries), 'GBR');
  assert.equal(iso3Of('SD', 'Sudan', pairs, countries), 'SDN', 'no production in the data: not among the pairs');
  assert.equal(iso3Of('CD', 'Congo - Kinshasa', pairs, countries), 'COD', 'another name at the EIA');
  assert.equal(iso3Of('TF', 'French Southern Territories', pairs, countries), undefined);
});
