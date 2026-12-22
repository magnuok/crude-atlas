import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitZoom } from './fitZoom.mjs';

test('the zoom at which a box fits the map', () => {
  assert.equal(fitZoom([-180, -85, 180, 85], 512), 0);
  assert.equal(fitZoom([0, 0, 45, 1], 512), 3);
  assert.equal(fitZoom([0, 0, 0, 40]) < fitZoom([0, 0, 0, 10]), true); // tall boxes count too
  assert.equal(fitZoom([5, 60, 5, 60]), Infinity);
});
