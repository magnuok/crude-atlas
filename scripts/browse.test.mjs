import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browseRecord, buildBrowse } from './browse.mjs';

const field = { id: 'me-field-ghawar', kind: 'field', name: 'GHAWAR', region: 'me', country: 'SA', hc: 'OIL', status: 'Producing', oe12: 200, startYear: 1951, discoveryYear: 1948, operator: 'Saudi Arabian Oil Co' };
const box = [49, 25, 49.6, 26];

test('a field row', () => {
  const r = browseRecord(field, box);
  assert.equal(r.kind, 'fields');
  const out = buildBrowse([r], new Set());
  const row = Object.fromEntries(out.cols.fields.map((c, i) => [c, out.fields[0][i]]));
  assert.equal(row.id, 'me-field-ghawar');
  assert.equal(row.name, 'Ghawar');
  assert.equal(row.basin, 'ghawar');
  assert.equal(row.oe12, 200);
  assert.equal(row.start, 1951);
  assert.equal(row.op, 'Saudi Aramco');
  assert.equal(row.lon, 49.3);
});

test('facilities: only the browsable types, typed', () => {
  const lng = browseRecord({ id: 'x-lng', kind: 'facility', name: 'Ras Laffan LNG', region: 'me', country: 'QA', category: 'lng', cap: 1400, startup: '1999', active: true }, [51.58, 25.9, 51.58, 25.9]);
  assert.equal(lng.kind, 'facilities');
  const out = buildBrowse([lng], new Set());
  assert.equal(out.facilities[0][out.cols.facilities.indexOf('type')], 'lng');
  assert.equal(out.facilities[0][out.cols.facilities.indexOf('start')], 1999);
  assert.equal(browseRecord({ id: 's', kind: 'facility', name: 'Template A', category: 'subsea' }, box), null);
  assert.equal(browseRecord({ id: 'f', kind: 'facility', name: 'FPSO X', category: 'floater' }, box).row.type, 'ships');
  assert.equal(browseRecord({ id: 'p', kind: 'facility', name: 'Alpha', category: 'fixed' }, box).row.type, 'platforms');
});

test('unnamed, satellite detections and superseded features are left out', () => {
  assert.equal(browseRecord({ ...field, name: '' }, box), null);
  assert.equal(browseRecord({ id: 'z', kind: 'facility', name: 'Platform XY-1', category: 'fixed', type: 'SATELLITE-DETECTED' }, box), null);
  assert.equal(browseRecord({ ...field, sup: 'ogim' }, box), null);
  assert.equal(browseRecord({ id: 'fl', kind: 'flare', name: 'Flaring – X' }, box), null);
});

test('sub-units of a field are dropped from the field rows', () => {
  const a = browseRecord(field, box);
  const b = browseRecord({ ...field, id: 'me-field-ghawar-part', name: 'Ghawar (Aramco) - Uthmaniyah' }, box);
  const out = buildBrowse([a, b], new Set(['me-field-ghawar-part']));
  assert.equal(out.fields.length, 1);
});

test('a pipeline row', () => {
  const r = browseRecord({ id: 'p1', kind: 'pipeline', name: 'Langeled', region: 'no', country: 'NO', medium: 'Gas', dimension: 44, lengthKm: 1166, phase: 'IN SERVICE', startYear: 2007 }, [-1, 53, 7, 61]);
  const out = buildBrowse([r], new Set());
  const row = Object.fromEntries(out.cols.pipelines.map((c, i) => [c, out.pipelines[0][i]]));
  assert.deepEqual([row.medium, row.dim, row.km, row.phase, row.start], ['Gas', 44, 1166, 'IN SERVICE', 2007]);
});
