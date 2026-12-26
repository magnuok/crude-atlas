import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUBLISHED, WRONG, figureFor, figureNote, missingFigures, wrongFigure } from './fieldFigures.mjs';

const own = { oilKbd: 650, year: 2026, by: 'MEED', url: 'https://example.com/' };
const gas = { gasMmcfd: 400, year: 2025, by: 'Petronas', url: 'https://example.com/', covers: 'Block I as a whole' };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-3, `${a} ≈ ${b}`);

test('a published figure fills in for a missing or older estimate, and gives way to one as new', () => {
  const at = (oil, gasYear = null) => figureFor('x', { oil, gas: gasYear }, { x: own });
  near(at(null).oil, (650 * 1000 * 365) / 6.2898 / 1e6); // MSm³ a year
  assert.equal(at(null).gas, undefined, 'the gas estimate is kept');
  assert.equal(at(null).year, 2026);
  assert.ok(at(2018));
  assert.ok(at(null, 2026), 'only the oil estimate’s year counts for an oil figure');
  assert.equal(at(2026), null);
  assert.equal(figureFor('y', {}, { x: own }), null);
});

test('gas figures: million cubic feet a day or billion m³ a year, against the gas estimate’s year', () => {
  near(figureFor('x', {}, { x: gas }).gas, 4.134);
  assert.equal(figureFor('x', {}, { x: gas }).oil, undefined);
  assert.equal(figureFor('x', {}, { x: { ...gas, gasMmcfd: undefined, gasBcm: 13 } }).gas, 13);
  assert.equal(figureFor('x', { gas: 2025 }, { x: gas }), null);
  assert.ok(figureFor('x', { oil: 2025 }, { x: gas }));
});

test('the note says what the figure is, whose it is, and from when', () => {
  const f = figureFor('x', {}, { x: own });
  assert.match(figureNote(f, { gas: 2022 }), /^Oil is the field's production capacity of 650,000 barrels a day.*MEED, 2026.*not measured production.*Gas is Global Energy Monitor's latest annual estimate \(2022\)/);
  assert.match(figureNote(f, {}), /no gas estimate/);
  const g = figureNote(figureFor('x', {}, { x: gas }), {});
  assert.match(g, /^Gas is the published production of about 400 million cubic feet a day \(Petronas, 2025: .*\), shown as a flat monthly profile\. It covers Block I as a whole\. There is no oil estimate\.$/);
  assert.match(figureNote(figureFor('x', {}, { x: { ...gas, gasMmcfd: undefined, gasBcm: 13 } }), {}), /about 13 billion m³ a year/);
});

test('a field with both: the gas and the condensate its plants delivered', () => {
  const both = { gasBcm: 196, condensateKbd: 665, year: 2024, by: 'IFP', url: 'https://example.com/', covers: 'what the plants delivered' };
  const at = (years) => figureFor('x', years, { x: both });
  assert.equal(at({}).gas, 196);
  near(at({}).oil, (665 * 1000 * 365) / 6.2898 / 1e6);
  assert.equal(at({ gas: 2025 }).gas, undefined, 'a newer gas estimate is used');
  assert.ok(at({ gas: 2025 }).oil);
  assert.equal(at({ gas: 2025, oil: 2025 }), null);
  assert.match(figureNote(at({}), {}), /^Gas is the published production of about 196 billion m³ a year and condensate that of about 665,000 barrels a day \(IFP, 2024: .*\), shown as a flat monthly profile\. It covers what the plants delivered\.$/);
  assert.match(figureNote(at({ gas: 2025 }), { gas: 2025 }), /^Condensate is the published production of about 665,000 barrels a day .*Gas is Global Energy Monitor's latest annual estimate \(2025\)\.$/);
});

test('every figure names its source', () => {
  for (const [id, f] of Object.entries(PUBLISHED)) assert.ok(/^[a-z]{2,4}-field-/.test(id) && (f.oilKbd ?? f.condensateKbd ?? f.gasMmcfd ?? f.gasBcm) > 0 && f.year > 2000 && f.by && /^https:\/\//.test(f.url), id);
});

test('an estimate looked up and found wrong is not used, until there is another', () => {
  const wrong = { x: { oilYear: 2018, why: 'it is the crude grade’s' }, z: { oilYear: 2025, gasYear: 2026, why: 'they are a record day’s' } };
  const at = (id, oil, gas) => wrongFigure(id, { oil, gas }, wrong);
  assert.deepEqual(at('x', 2018, 2018), { oil: true, gas: false, note: " Global Energy Monitor's oil estimate for 2018 is not used: it is the crude grade’s." });
  assert.equal(at('x', 2024, null), null);
  assert.equal(at('y', 2018, null), null);
  assert.deepEqual(at('z', 2025, 2026), { oil: true, gas: true, note: " Global Energy Monitor's oil estimate for 2025 and gas estimate for 2026 are not used: they are a record day’s." });
  assert.equal(at('z', 2026, 2026).oil, false);
  for (const [id, w] of Object.entries(WRONG)) assert.ok(/^[a-z]{2,4}-field-/.test(id) && (w.oilYear ?? w.gasYear) > 1950 && w.why, id);
});

test('a figure whose field is no longer in its region is reported', () => {
  assert.deepEqual(missingFigures(new Set(['me-field-a']), 'me', { 'me-field-a': own, 'me-field-b': own, 'af-field-c': own }), ['me-field-b']);
});
