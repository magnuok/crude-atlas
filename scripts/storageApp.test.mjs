import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_COLOR, storageAlso, storagePoint } from '../shared/storageCore.ts';
import { INTERACTIVE_LAYERS, firstPick } from '../src/map/pickCore.ts';
import { PIPE_COLORS } from '../src/config/colors.ts';
import { COLORS, drawFeatures } from '../shared/ogCore.mjs';
import { describeFeature } from '../shared/previewCore.mjs';
import { toggleOf } from '../src/app/layerPrefs.ts';

test('every area has a marker, at its own position', () => {
  assert.deepEqual(storagePoint({ at: [3.5, 60.4] }), { type: 'Point', coordinates: [3.5, 60.4] });
  assert.equal(storagePoint({}), null);
});

test('the words an area is also found by: licence, operator, the licence a Dutch area is part of', () => {
  assert.equal(storageAlso({ name: 'Northern Lights', licence: 'EL001', operator: 'Northern Lights JV DA' }), 'EL001 Northern Lights JV DA');
  assert.equal(storageAlso({ name: 'K08a', licence: 'K08a', part: 'K08a, K10a & K17a' }), 'K08a, K10a & K17a');
  assert.equal(storageAlso({ name: 'Sleipner' }), '');
});

const hit = (...ids) => firstPick(ids, INTERACTIVE_LAYERS, (id) => id);

test('a click on a permitted site inside a licence opens the site', () => {
  assert.equal(hit('storage-exploring-fill', 'licences-fill', 'storage-sites-fill'), 'storage-sites-fill');
  assert.equal(hit('fields-fill', 'storage-sites-fill'), 'storage-sites-fill', 'also in the emptied gas field it lies in');
});

test('a click on a field in an exploration area opens the field; on a marker, the storage', () => {
  assert.equal(hit('storage-exploring-fill', 'fields-fill'), 'fields-fill');
  assert.equal(hit('storage-exploring-fill', 'licences-fill'), 'storage-exploring-fill');
  assert.equal(hit('flaring-circle', 'emissions-circle', 'storage-marker'), 'storage-marker');
  assert.equal(hit('facilities-icon', 'storage-marker'), 'facilities-icon');
  assert.equal(hit('basemap-roads'), undefined);
});

test('CO₂ pipelines and storage have one colour, on the map and in link previews', () => {
  assert.equal(PIPE_COLORS['Co2 injection'], STORAGE_COLOR);
  assert.equal(COLORS.pipe['Co2 injection'], STORAGE_COLOR);
  assert.equal(COLORS.storage, STORAGE_COLOR);
});

test('opening storage from the search switches its own layer on', () => {
  assert.equal(toggleOf('storage'), 'storage');
});

test('a link preview says what the place is', () => {
  const row = ['no-storage-el001', 'Northern Lights', 'storage', 'no', [3.2, 60.2, 3.9, 60.6], 'NO', 'Storing', 0, 'storage', 'EL001 Northern Lights JV DA'];
  const d = describeFeature(row, { kind: 'storage', name: 'Northern Lights', country: 'NO', stage: 'Storing', operator: 'Northern Lights JV DA' });
  assert.equal(d.title, 'Northern Lights – CO₂ storage site, Norway');
  assert.match(d.description, /^CO₂ storage site in Norway – storing\. Operated by Northern Lights JV DA\./);
  assert.equal(d.card.kicker, 'CO₂ storage site · Norway');
  const x = describeFeature(['no-storage-exl005', 'EXL005', 'storage', 'no', [5, 57, 6, 58], 'NO', 'Exploring', 0, 'storage']);
  assert.equal(x.title, 'EXL005 – CO₂ exploration area, Norway');
});

test('a link preview’s picture shows the area that was shared, and no other', () => {
  const square = { layer: 'storage', type: 3, parts: [[[0, 0], [50, 0], [50, 50], [0, 0]]], props: { id: 'no-storage-el001' } };
  const point = { layer: 'storagepoints', type: 1, parts: [[[600, 300]]], props: { id: 'no-storage-sleipner' } };
  const on = drawFeatures([square], 6, 'no-storage-el001');
  assert.equal(on.found, true);
  assert.ok(on.top.includes(STORAGE_COLOR));
  assert.ok(drawFeatures([point], 6, 'no-storage-sleipner').top.includes(STORAGE_COLOR));
  assert.equal(drawFeatures([square, point], 6, 'no-field-1').base, '');
});
