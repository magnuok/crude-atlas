import assert from 'node:assert/strict';
import test from 'node:test';
import { fixFacility } from './facilityFixes.mjs';
import { LNG_CAPACITY, withLngCapacity } from './lngCapacity.mjs';

const lng = (id, extra = {}) => ({ id, category: 'lng', type: 'LNG export (liquefaction)', name: 'X', active: true, phase: 'OPERATIONAL', capacity: '434 MMcf/d (≈ 3.3 Mt/yr LNG)', ...extra });

test('a plant listed with one train gets the whole plant’s capacity, with the source and what OGIM gives', () => {
  const p = withLngCapacity(lng('ogim-123452'));
  assert.equal(p.capacity, '2 880 MMcf/d (≈ 21.9 Mt/yr LNG)');
  assert.match(p.fixNote, /all six trains/);
  assert.match(p.fixNote, /Offshore Technology/);
  assert.match(p.fixNote, /3\.3 Mt\/yr/);
});

test('a source that gives gas a day is kept as it is', () => {
  assert.equal(withLngCapacity(lng('ogim-123409')).capacity, '3 600 MMcf/d (≈ 27.4 Mt/yr LNG)');
});

test('Iran LNG is being built with two trains', () => {
  assert.equal(withLngCapacity(lng('ogim-123734', { phase: 'UNDER CONSTRUCTION' })).capacity, '1 420 MMcf/d (≈ 10.8 Mt/yr LNG)');
});

test('other plants come back unchanged', () => {
  const p = lng('ogim-123437');
  assert.equal(withLngCapacity(p), p);
});

test('the capacity goes together with another correction, and both reasons are shown', () => {
  const p = fixFacility(lng('ogim-123729', { active: false, phase: 'INACTIVE' }));
  assert.equal(p.active, true);
  assert.equal(p.capacity, '1 946 MMcf/d (≈ 14.8 Mt/yr LNG)');
  assert.match(p.fixNote, /Train 1.*all four trains/s);
});

test('every row has one figure and an https source, and no plant stands twice', () => {
  const seen = new Set();
  for (const r of LNG_CAPACITY) {
    assert.match(r.plant, /^ogim-\d+$/);
    assert.ok(!seen.has(r.plant), r.plant);
    seen.add(r.plant);
    assert.equal([r.mtpa, r.mmcfd].filter((v) => v > 0).length, 1, r.plant);
    assert.ok((r.mtpa ?? r.mmcfd / 131.5) < 40, r.plant);
    assert.match(r.from.url, /^https:\/\//, r.plant);
    assert.ok(r.from.label, r.plant);
  }
});
