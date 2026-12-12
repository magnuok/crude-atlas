import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subunitIds } from './basins.mjs';

const pt = (id, name, oe12, lon = -101.9, lat = 32) => ({ id, name, oe12, lon, lat });

test('assets and Texas operator units sit inside the whole field with the same stem', () => {
  const out = subunitIds([
    pt('trend', 'Spraberry Trend', 200),
    pt('oxy', 'Spraberry (Trend Area) - Oxyrock Operating', 10, -101.8),
    pt('oxy-asset', 'Spraberry (Trend Area) - Oxyrock Operating Oil and Gas Asset', 12, -101.8),
    pt('apache-asset', 'Spraberry (Trend Area) - Apache Corporation Oil and Gas Asset', 8, -101.95),
  ]);
  assert.equal(out.get('oxy'), 'trend');
  assert.ok(out.has('oxy-asset'));
  assert.equal(out.get('apache-asset'), 'trend');
  assert.equal(out.has('trend'), false);
});

test('an operator unit is never a part of another operator unit', () => {
  const out = subunitIds([
    pt('a', 'Briscoe Ranch (Eagleford) - Javelin Energy Partners Mgmt', 5),
    pt('b', 'Briscoe Ranch (Eagleford) - Ineos Usa Oil & Gas', 4),
    pt('a-asset', 'Briscoe Ranch (Eagleford) - Javelin Energy Partners Mgmt Oil and Gas Asset', 3),
  ]);
  assert.equal(out.has('a'), false);
  assert.equal(out.has('b'), false);
  assert.ok(out.has('a-asset'));
});

test('fields far apart are not parts of each other', () => {
  const out = subunitIds([pt('trend', 'Spraberry Trend', 200), pt('x', 'Spraberry (Trend Area) - Far Away', 10, -95)]);
  assert.equal(out.size, 0);
});
