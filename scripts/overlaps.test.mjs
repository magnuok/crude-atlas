import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OVERLAPS, fieldParts, missingOverlaps } from './overlaps.mjs';

const pt = (id, name, oe12, lon = 52, lat = 46) => ({ id, name, oe12, lon, lat });

test('a curated duplicate is a part of the field that is counted', () => {
  const parts = fieldParts([pt('cis-field-north-caspian', 'North Caspian', 33), pt('cis-field-kashagan', 'Kashagan', 31)]);
  assert.equal(parts.get('cis-field-kashagan'), 'cis-field-north-caspian');
  assert.equal(parts.has('cis-field-north-caspian'), false);
});

test('a curated pair applies only when both fields are in the data', () => {
  assert.equal(fieldParts([pt('cis-field-kashagan', 'Kashagan', 31)]).size, 0);
});

test('name-based sub-units still come through', () => {
  const parts = fieldParts([pt('t', 'Spraberry Trend', 200, -101.9, 32), pt('a', 'Spraberry (Trend Area) - Apache Corporation Oil and Gas Asset', 8, -101.95, 32)]);
  assert.equal(parts.get('a'), 't');
});

test('every curated part names a different field and says why', () => {
  for (const o of OVERLAPS) {
    assert.notEqual(o.part, o.of);
    assert.ok(o.why.length > 10, o.part);
  }
  // a part is never also the field counted for another pair (no chains)
  const counted = new Set(OVERLAPS.map((o) => o.of));
  for (const o of OVERLAPS) assert.equal(counted.has(o.part), false, o.part);
});

test('curated ids missing from the data are reported', () => {
  const ids = new Set(OVERLAPS.flatMap((o) => [o.part, o.of]));
  ids.delete('cis-field-kashagan');
  assert.deepEqual(missingOverlaps(ids).map((o) => o.part), ['cis-field-kashagan']);
});

test('a project and its fields, and two listings of one field, count once', () => {
  const pts = [
    pt('au-field-aplng', 'APLNG', 18.7, 148.3, -27), pt('au-field-combabula', 'Combabula', 5.4, 149.5, -26.3), pt('au-field-combabula-north', 'Combabula North', 1.3, 149.3, -26.1),
    pt('us-field-kern-river-chevron-u-s-a-oil-and-gas-asset', 'Kern River - Chevron U.S.A. Oil and Gas Asset', 2.07, -119, 35.4),
    pt('us-field-kern-river-chevron-u-s-a-kern-river-oil-and-gas-asset', 'Kern River - Chevron U.S.A. (Kern River) Oil and Gas Asset', 2.21, -119, 35.4),
  ];
  const parts = fieldParts(pts);
  assert.deepEqual(pts.filter((p) => !parts.has(p.id)).map((p) => p.id), ['au-field-aplng', 'us-field-kern-river-chevron-u-s-a-oil-and-gas-asset']);
});

test('no field is a part twice', () => {
  assert.equal(new Set(OVERLAPS.map((o) => o.part)).size, OVERLAPS.length);
});

test('a project, block or company-wide entry counts once, not again as its fields', () => {
  const cases = {
    'asia-field-daqing': ['asia-field-saertu', 'asia-field-xingshugang', 'asia-field-lamadian', 'asia-field-qingshen'],
    'asia-field-qinghai': ['asia-field-sebei', 'asia-field-sebei-1', 'asia-field-sebei-2', 'asia-field-tainan'],
    'cis-field-sakhalin-2': ['cis-field-lunskoye', 'cis-field-piltun-astokhskoye'],
    'me-field-greater-burgan': ['me-field-magwa'],
    'me-field-missan': ['me-field-fakkah', 'me-field-abu-gharb'],
    // the concession's figure is an owner's share; its field carries the block's whole output
    'me-field-safah-wadi-latham': ['me-field-suneinah-oil-and-gas-concession'],
  };
  for (const [of, fields] of Object.entries(cases)) {
    const parts = fieldParts([of, ...fields].map((id, i) => pt(id, `${id} ${i}`, 10, 52 + i, 46)));
    assert.deepEqual([...parts].sort(), fields.map((f) => [f, of]).sort(), of);
  }
});
