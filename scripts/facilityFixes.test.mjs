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
  const ids = ['ogim-123529', 'ogim-123729', 'ogim-123474', 'ogim-123416', 'ogim-123430', 'ogim-123775', 'ogim-123886', 'ogim-123550',
    'ogim-123689', 'ogim-123826', 'ogim-123397', 'ogim-123415', 'ogim-123364', 'ogim-123380'];
  for (const id of ids) {
    const p = fixFacility(fac(id, { category: 'lng', active: false, phase: 'INACTIVE' }));
    assert.equal(p.active, true);
    assert.equal(p.phase, 'OPERATIONAL');
    assert.ok(p.fixNote);
  }
});

test('an export plant listed as an import terminal is an export plant, from the year it started', () => {
  const p = fixFacility(fac('ogim-123364', { category: 'lng', type: 'LNG import (regasification)', active: false, processing: false, startup: '2009-01-01' }));
  assert.equal(p.type, 'LNG export (liquefaction)');
  assert.equal(p.processing, true);
  assert.equal(p.startup, '2019-01-01');
});

test('an import ship listed as an export plant is an import terminal, and as idle as before', () => {
  const p = fixFacility(fac('ogim-123838', { category: 'lng', type: 'LNG export (liquefaction)', active: false, phase: 'INACTIVE', processing: true }));
  assert.equal(p.type, 'LNG import (regasification)');
  assert.equal(p.processing, false);
  assert.equal(p.phase, 'INACTIVE');
});

test('a plant in the wrong place is moved, and its name put right', () => {
  const f = { type: 'Feature', geometry: { type: 'Point', coordinates: [122.236, -17.962] }, properties: fac('ogim-123535', { name: 'Ichthys Flng Terminal' }) };
  const g = fixFeature(f);
  assert.deepEqual(g.geometry.coordinates, [130.9225, -12.5215]);
  assert.equal(g.properties.name, 'Ichthys LNG Terminal');
  assert.match(g.properties.fixNote, /Darwin/);
  assert.deepEqual(f.geometry.coordinates, [122.236, -17.962], 'the source is left as it was');
});

test('Malaysia’s two floating plants are at their fields off Sabah', () => {
  const at = (id) => fixFeature({ geometry: { type: 'Point', coordinates: [113, 12] }, properties: fac(id, { name: 'Dua Flng Terminal' }) });
  assert.deepEqual(at('ogim-123490').geometry.coordinates, [115.8511, 7.3827]);
  assert.equal(at('ogim-123490').properties.name, 'Dua Flng Terminal');
  assert.deepEqual(at('ogim-123489').geometry.coordinates, [115.4343, 6.4457]);
});

test('three floating plants are where the satellite sees their flares', () => {
  const at = (id, p) => fixFeature({ geometry: { type: 'Point', coordinates: [1, 2] }, properties: fac(id, p) });
  assert.deepEqual(at('ogim-123544').geometry.coordinates, [123.3183, -13.7858]); // Prelude
  assert.deepEqual(at('ogim-123451').geometry.coordinates, [41.1354, -11.2143]); // Coral South
  const gta = at('ogim-123775', { phase: 'UNDER CONSTRUCTION' }); // moved and, as before, opened
  assert.deepEqual(gta.geometry.coordinates, [-16.6026, 16.0664]);
  assert.equal(gta.properties.active, true);
  assert.equal(gta.properties.startup, '2025-01-01');
  assert.match(gta.properties.fixNote, /shipped LNG since 2025.*10 km/);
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
    assert.ok(['scale', 'duplicate', 'closed', 'open', 'type', 'move', 'country', 'remove'].includes(f.fix), f.fix);
    for (const id of f.ids) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
    }
  }
});
