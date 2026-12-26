import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productionPeriod } from '../shared/placeCore.ts';
import { rollUpParts } from './gemFields.mjs';

const tile = (p) => productionPeriod(p).tile;

test('a field says what its figure is: reported, an estimate for a year, or a capacity', () => {
  assert.equal(tile({ oe12: 5 }), 'last 12 months');
  assert.equal(tile({ oe12: 5, prodYear: 2026 }), 'last 12 months', 'reported monthly, in a region where estimates have a year');
  assert.equal(tile({ oe12: 5, prodYear: 2012, prodBasis: 'estimate' }), 'estimate for 2012');
  assert.equal(tile({ oe12: 5, prodYear: 2025, prodBasis: 'published' }), 'in 2025');
  assert.equal(tile({ oe12: 5, gas12: 0, prodYear: 2026, prodBasis: 'capacity' }), 'capacity, 2026');
  assert.equal(tile({ oe12: 5, gas12: 4, prodYear: 2023, prodBasis: 'capacity' }), 'oil capacity + gas estimate', 'only the oil is a capacity');
});

test('in the list of a plant’s fields', () => {
  assert.equal(productionPeriod({ prodYear: 2025, prodBasis: 'published' }).row, ' in 2025');
  assert.equal(productionPeriod({ prodYear: 2026 }).row, '');
  assert.equal(productionPeriod({ prodYear: 2012, prodBasis: 'estimate' }).row, ' in 2012');
  assert.equal(productionPeriod({ prodYear: 2026, prodBasis: 'capacity' }).row, ' capacity');
});

test('a play that becomes the sum of its reported parts is no longer an estimate', () => {
  const make = (id, x) => ({ id, npdid: id, name: id, oil12: 1, gas12: 0, oe12: 1, prodYear: 2026, monthly: [{ y: 2026, m: 1, oil: 1, gas: 0, oe: 1 }], ...x });
  const info = [make('p', { prodYear: 2022, prodBasis: 'estimate' }), make('a', { partOf: 'p' }), make('b', { partOf: 'p' })];
  const features = info.map(({ monthly, ...properties }) => ({ properties: { ...properties } }));
  rollUpParts(features, info, info.map((x) => ({ npdid: x.id, note: '' })), new Set(['a', 'b']));
  assert.equal(features[0].properties.oe12, 2);
  assert.equal(tile(features[0].properties), 'last 12 months');
});
