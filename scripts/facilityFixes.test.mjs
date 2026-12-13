import assert from 'node:assert/strict';
import test from 'node:test';
import { FACILITY_FIXES, fixFacility } from './facilityFixes.mjs';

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
    assert.ok(['scale', 'duplicate', 'closed', 'country', 'remove'].includes(f.fix), f.fix);
    for (const id of f.ids) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
    }
  }
});
