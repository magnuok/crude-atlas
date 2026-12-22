// Run: node --test scripts/emissions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { emissionFigure, latestTotals } from '../src/lib/emissionsCore.mjs';

test('the world figure is the total of the data, whatever the tiles on the screen hold', () => {
  const desktop = emissionFigure({ zoom: 1.4, focused: false, shown: 42000, total: 165430 });
  const phone = emissionFigure({ zoom: 0.45, focused: false, shown: 35000, total: 165430 });
  assert.deepEqual(desktop, { value: 165430, scope: 'world' });
  assert.deepEqual(phone, desktop);
});

test('without a total (data from before it) the figure says it holds only the larger sources', () => {
  assert.deepEqual(emissionFigure({ zoom: 1.4, focused: false, shown: 42000 }), { value: 42000, scope: 'larger' });
});

test('a part of the map: larger sources until everything is in the tiles', () => {
  assert.equal(emissionFigure({ zoom: 5, focused: false, shown: 10, total: 100 }).scope, 'larger');
  assert.deepEqual(emissionFigure({ zoom: 7.2, focused: false, shown: 10, total: 100 }), { value: 10, scope: 'all' });
});

test('one country in focus never shows the world total', () => {
  assert.deepEqual(emissionFigure({ zoom: 1.4, focused: true, shown: 3, total: 100 }), { value: 3, scope: 'larger' });
});

test('latestTotals adds the latest year per layer, each source once', () => {
  const t = latestTotals();
  t.add('flares', { id: 'a', latest: 1.25 });
  t.add('flares', { id: 'a', latest: 1.25 });
  t.add('flares', { id: 'b', latest: 2 });
  t.add('flares', { id: 'c', latest: null });
  t.add('emissions', { id: 'a', latest: 7 });
  t.add('fields', { id: 'f', latest: 9 });
  assert.deepEqual(t.sums(), { flares: 3.3, emissions: 7 });
});
