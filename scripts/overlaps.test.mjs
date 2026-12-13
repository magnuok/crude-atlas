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
