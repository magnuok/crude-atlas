import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeField } from './gemPlaces.mjs';
import { PROJECTS } from './storageProjects.mjs';

test('Jilin is at Songyuan, not near Changchun, and says that the marker is not at the wells', () => {
  const { geometry, moved, note } = placeField('asia-field-jilin', { type: 'Point', coordinates: [125.5528, 43.6487] });
  assert.deepEqual(geometry, { type: 'Point', coordinates: [124.8253, 45.1419] });
  assert.equal(moved, true);
  assert.match(note, /^ The marker is at the city of Songyuan/);
  const [lon, lat] = PROJECTS['PRJ-CHN-jilin'].at;
  assert.ok(Math.hypot(lon - 124.8253, lat - 45.1419) < 0.01, 'its CO₂ project is at the same place');
});

test('every other field stays where it is', () => {
  const g = { type: 'Point', coordinates: [1, 2] };
  assert.deepEqual(placeField('asia-field-daqing', g), { geometry: g, moved: false, note: '' });
});
