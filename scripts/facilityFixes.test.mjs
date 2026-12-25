import assert from 'node:assert/strict';
import test from 'node:test';
import { FACILITY_FIXES, fixFacility, fixFeature } from './facilityFixes.mjs';

const fac = (id, extra = {}) => ({ id, kind: 'facility', src: 'ogim', category: 'refinery', country: 'CA', name: 'X', active: true, phase: 'OPERATIONAL', capacity: '714 000 bbl/d', ...extra });

test('a capacity in the wrong unit is scaled, with the reason', () => {
  const p = fixFacility(fac('ogim-56'));
  assert.equal(p.capacity, '113 500 bbl/d');
  assert.match(p.fixNote, /m³/);
});

test('a duplicate is left out; a closed plant is inactive with the year', () => {
  assert.equal(fixFacility(fac('ogim-511', { country: 'BR' })), null);
  const p = fixFacility(fac('ogim-180', { country: 'UK' }));
  assert.equal(p.active, false);
  assert.equal(p.phase, 'CLOSED 2012');
  assert.match(p.fixNote, /2012/);
});

test('a plant in the wrong country gets the right one', () => {
  assert.equal(fixFacility(fac('ogim-188', { country: 'UK' })).country, 'IE');
});

test('a plant that runs is in use, whatever OGIM says, with the reason', () => {
  for (const id of ['ogim-123529', 'ogim-123729']) {
    const p = fixFacility(fac(id, { category: 'lng', active: false, phase: 'INACTIVE' }));
    assert.equal(p.active, true);
    assert.equal(p.phase, 'OPERATIONAL');
    assert.ok(p.fixNote);
  }
});

test('a plant in the wrong place is moved, and its name put right', () => {
  const f = { type: 'Feature', geometry: { type: 'Point', coordinates: [122.236, -17.962] }, properties: fac('ogim-123535', { name: 'Ichthys Flng Terminal' }) };
  const g = fixFeature(f);
  assert.deepEqual(g.geometry.coordinates, [130.9225, -12.5215]);
  assert.equal(g.properties.name, 'Ichthys LNG Terminal');
  assert.match(g.properties.fixNote, /Darwin/);
  assert.deepEqual(f.geometry.coordinates, [122.236, -17.962], 'the source is left as it was');
});

test('a feature that is left out is null; one without a move keeps its place', () => {
  const at = { type: 'Point', coordinates: [1, 2] };
  assert.equal(fixFeature({ geometry: at, properties: fac('ogim-511') }), null);
  assert.equal(fixFeature({ geometry: at, properties: fac('ogim-1') }).geometry, at);
});

test('US terminals: the capacity is storage, not a flow', () => {
  const p = fixFacility(fac('ogim-7466584', { category: 'terminal', country: 'US', capacity: '95 000 000 bbl/d' }));
  assert.equal(p.capacity, '95 000 000 bbl storage');
  assert.match(p.fixNote, /storage/);
  // other countries' terminals and other categories are left as they are
  assert.equal(fixFacility(fac('ogim-9', { category: 'terminal', country: 'MX', capacity: '4 100 bbl/d' })).capacity, '4 100 bbl/d');
  assert.equal(fixFacility(fac('ogim-612', { country: 'US', capacity: '665 000 bbl/d' })).capacity, '665 000 bbl/d');
});

test('facilities without a fix come back unchanged', () => {
  const p = fac('ogim-1');
  assert.equal(fixFacility(p), p);
});

test('every fix names its ids, its kind and why; no id twice', () => {
  const seen = new Set();
  for (const f of FACILITY_FIXES) {
    assert.ok(f.why?.length > 10, JSON.stringify(f));
    assert.ok(['scale', 'duplicate', 'closed', 'open', 'move', 'country', 'remove'].includes(f.fix), f.fix);
    for (const id of f.ids) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
    }
  }
});
