import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tourStops, stepTour, largestBasins, TOUR_STEP_MS } from '../src/lib/tourCore.mjs';

const WORLD = [-170, -55, 175, 75];
const basin = (id, lon, kboed) => ({ id, name: id.toUpperCase(), lon, lat: 0, bbox: [lon - 1, -1, lon + 1, 1], kboed, fields: 10, top: ['A'], countries: ['XX'] });

test('the tour starts with the world, then the largest basins west to east', () => {
  const basins = [basin('a', 50, 100), basin('b', -100, 300), basin('c', 10, 200), basin('z', 0, 0)];
  const stops = tourStops(basins, { world: WORLD, count: 2 });
  assert.equal(stops[0].id, 'world');
  assert.equal(stops[0].world, true);
  assert.deepEqual(stops[0].bbox, WORLD);
  assert.equal(stops[0].kboed, 600);
  assert.equal(stops[0].fields, 40);
  assert.deepEqual(stops.slice(1).map((s) => s.id), ['b', 'c']);
  assert.equal(TOUR_STEP_MS, 9000);
});

test('the default is the 12 largest producing basins', () => {
  const basins = Array.from({ length: 20 }, (_, i) => basin(`b${i}`, i, i + 1));
  const stops = tourStops(basins, { world: WORLD });
  assert.equal(stops.length, 13);
  assert.equal(stops.slice(1).some((s) => s.id === 'b0'), false);
});

test('no tour without at least two basins', () => {
  assert.deepEqual(tourStops([], { world: WORLD }), []);
  assert.deepEqual(tourStops([basin('a', 0, 5)], { world: WORLD }), []);
  assert.deepEqual(tourStops([basin('a', 0, 5), basin('b', 1, 0)], { world: WORLD }), []);
});

test('stepTour wraps around', () => {
  assert.equal(stepTour(11, 12, 1), 0);
  assert.equal(stepTour(0, 12, -1), 11);
  assert.equal(stepTour(3, 12, 1), 4);
});

test('largest fields without registry codes, each once', () => {
  const b = (id, lon, top) => ({ ...basin(id, lon, 10), top });
  const stops = tourStops([b('a', 0, ['8870EEEEE/Athabasca Oil Asset', '8591FFFF/Athabasca Oil Asset', 'Kakwa']), b('b', 1, ['SK408'])], { world: WORLD });
  assert.deepEqual(stops[1].top, ['Athabasca Oil Asset', 'Kakwa']);
  assert.deepEqual(stops[2].top, ['SK408']);
});

test('largestBasins: producing basins, largest first', () => {
  const list = [basin('a', 0, 5), basin('b', 1, 50), basin('c', 2, 0), basin('d', 3, 20)];
  assert.deepEqual(largestBasins(list, 2).map((b) => b.id), ['b', 'd']);
  assert.deepEqual(largestBasins(list, 8).map((b) => b.id), ['b', 'd', 'a']);
  assert.deepEqual(largestBasins([], 8), []);
});
