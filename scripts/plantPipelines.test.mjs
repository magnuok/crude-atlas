import test from 'node:test';
import assert from 'node:assert/strict';
import { plantPipelines } from './plantPipelines.mjs';

const plant = (id, category, lon, lat) => ({ id, category, lon, lat });
const pipe = (id, medium, coordinates, phase = 'IN SERVICE') => ({ id, medium, phase, geometry: { type: 'MultiLineString', coordinates } });

test('a pipeline belongs to the plant its end lies at, not to one it passes', () => {
  const plants = [plant('lng', 'lng', 10, 0), plant('mid', 'gasplant', 5, 0)];
  // two pieces that meet at the plant in the middle
  assert.deepEqual([...plantPipelines(plants, [pipe('p', 'Gas', [[[0, 0], [5, 0]], [[5, 0], [10, 0.005]]])])], [['lng', ['p']]]);
});

test('oil goes to refineries and terminals, gas to gas plants and LNG plants', () => {
  const plants = [plant('r', 'refinery', 1, 1), plant('g', 'gasplant', 1.005, 1)];
  const m = plantPipelines(plants, [pipe('oil', 'Oil', [[[0, 0], [1.004, 1]]]), pipe('gas', 'Gas', [[[0, 0], [1, 1]]])]);
  assert.deepEqual([m.get('r'), m.get('g')], [['oil'], ['gas']]);
});

test('only pipelines in use, only the nearest plant, and not beyond 2 km', () => {
  const plants = [plant('a', 'terminal', 1, 1), plant('b', 'terminal', 1.01, 1)];
  assert.equal(plantPipelines(plants, [pipe('x', 'Oil', [[[0, 0], [1, 1]]], 'DECOMMISSIONED')]).size, 0);
  assert.deepEqual([...plantPipelines(plants, [pipe('x', 'Oil', [[[0, 0], [1.001, 1]]])])], [['a', ['x']]]);
  assert.equal(plantPipelines(plants, [pipe('x', 'Oil', [[[0, 0], [1, 1.03]]])]).size, 0);
});
