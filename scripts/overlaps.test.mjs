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

test('Algeria: Hassi Messaoud and the Berkine plant count once', () => {
  const parts = fieldParts([pt('af-field-hassi-messaoud', 'Hassi Messaoud', 27, 6.05, 31.6), pt('af-field-hassi-messaoud-nord', 'Hassi Messaoud Nord', 41, 8.11, 31.13),
    pt('af-field-hassi-berkine', 'Hassi Berkine', 16, 8.25, 31.05), pt('af-field-hassi-berkine-sud', 'Hassi Berkine Sud', 14, 8.1, 31)]);
  assert.deepEqual([...parts], [['af-field-hassi-messaoud-nord', 'af-field-hassi-messaoud'], ['af-field-hassi-berkine', 'af-field-hassi-berkine-sud']]);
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

const unit = (id, name, oe12, year, area = 'Louisiana', operator = null) => ({ ...pt(id, name, oe12, -93.5, 32), year, area, country: 'US', operator });

test('a former operator’s old estimate is left out where the field has newer figures', () => {
  const parts = fieldParts([
    unit('swn', 'Grogan - SWN Production (Louisiana), LLC Gas Asset', 2.5, 2023, 'Louisiana', 'Swn Production (Louisiana)'),
    unit('indigo', 'Grogan - Indigo Minerals Gas Asset', 1.9, 2020, 'Louisiana', 'Indigo Minerals'),
    unit('other', 'Grogan - Tellurian Operating Gas Asset', 1, 2023, 'Louisiana', 'Tellurian Operating'),
    unit('expand', 'Grogan - Expand Operating Gas Asset', 4.2, 2025, 'Louisiana', 'Expand Operating'),
    unit('aethon', 'Grogan - Aethon Energy Gas Asset', 6, 2025, 'Louisiana', 'Aethon Energy Operating'),
    unit('lag', 'Grogan - Bpx Operating Gas Asset', 1, 2024, 'Louisiana', 'Bpx Operating'), // a year behind is no sign of anything
  ]);
  // counted by the same company's newer unit if it has one, else by the field's largest
  assert.deepEqual(Object.fromEntries(parts), { swn: 'expand', indigo: 'expand', other: 'aethon' });
});

test('old estimates stay where nothing newer covers the same field in the same state', () => {
  assert.equal(fieldParts([
    unit('a', 'Wildcat - Converse County - Chesapeake Oil and Gas Asset', 2, 2020, 'Wyoming'),
    unit('b', 'Wildcat - Campbell County - Eog Resources Oil and Gas Asset', 5, 2024, 'Wyoming'),
    unit('c', 'Holly - Indigo Minerals Gas Asset', 1, 2020),
    unit('d', 'Holly - Someone Gas Asset', 1, 2025, 'Colorado'),
  ]).has('c'), false);
  assert.equal(fieldParts([unit('a', 'Wildcat - Converse County - Chesapeake Oil and Gas Asset', 2, 2020, 'Wyoming'), unit('b', 'Wildcat - Campbell County - Eog Resources Oil and Gas Asset', 5, 2024, 'Wyoming')]).size, 0);
  // no years given (the map tiles): nothing to compare
  assert.equal(fieldParts([pt('x', 'Grogan - Indigo Minerals Gas Asset', 2), pt('y', 'Grogan - Expand Operating Gas Asset', 4)]).size, 0);
});
