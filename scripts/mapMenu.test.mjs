import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLatLon, clampMenu, placeId } from '../src/lib/mapMenuCore.mjs';

test('formatLatLon names the hemispheres', () => {
  assert.equal(formatLatLon(59.61751, 5.50312), '59.6175° N, 5.5031° E');
  assert.equal(formatLatLon(-22.9, -43.2), '22.9000° S, 43.2000° W');
});

test('clampMenu keeps the menu on screen', () => {
  assert.deepEqual(clampMenu(1400, 880, 260, 300, 1440, 900), { left: 1172, top: 592 });
  assert.deepEqual(clampMenu(10, 10, 260, 300, 1440, 900), { left: 10, top: 10 });
  // a phone narrower than the menu: pinned to the margin
  assert.deepEqual(clampMenu(300, 400, 360, 300, 320, 640), { left: 8, top: 332 });
});

test('placeId is the rounded position', () => {
  assert.equal(placeId(59.61751, 5.50312), '59.6175,5.5031');
});
