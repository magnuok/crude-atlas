import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUBLISHED, figureFor, figureNote, missingFigures } from './fieldFigures.mjs';

const own = { oilKbd: 650, year: 2026, by: 'MEED', url: 'https://example.com/' };

test('a published capacity fills in for a missing or older estimate, and gives way to one as new', () => {
  const at = (oilYear) => figureFor('x', oilYear, { x: own });
  assert.ok(Math.abs(at(null).oil - (650 * 1000 * 365) / 6.2898 / 1e6) < 1e-9); // MSm³ a year
  assert.equal(at(null).year, 2026);
  assert.ok(at(2018));
  assert.equal(at(2026), null);
  assert.equal(figureFor('y', null, { x: own }), null);
});

test('the note says that it is a capacity, whose it is, and from when', () => {
  const f = figureFor('x', null, { x: own });
  assert.match(figureNote(f, 2022), /^Oil is the field's production capacity of 650,000 barrels a day.*MEED, 2026.*not measured production.*Gas is Global Energy Monitor's latest annual estimate \(2022\)/);
  assert.match(figureNote(f, null), /no gas estimate/);
});

test('every figure names its source', () => {
  for (const [id, f] of Object.entries(PUBLISHED)) assert.ok(/^[a-z]{2,4}-field-/.test(id) && f.oilKbd > 0 && f.year > 2000 && f.by && /^https:\/\//.test(f.url), id);
});

test('a figure whose field is no longer in its region is reported', () => {
  assert.deepEqual(missingFigures(new Set(['me-field-a']), 'me', { 'me-field-a': own, 'me-field-b': own, 'af-field-c': own }), ['me-field-b']);
});
