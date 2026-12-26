import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crowdedPoints, placeField } from './gemPlaces.mjs';
import { PROJECTS } from './storageProjects.mjs';

test('Jilin is at Songyuan, not near Changchun, and says that the marker is not at the wells', () => {
  const { geometry, accuracy, note } = placeField('asia-field-jilin', { type: 'Point', coordinates: [125.5528, 43.6487] });
  assert.deepEqual(geometry, { type: 'Point', coordinates: [124.8253, 45.1419] });
  assert.equal(accuracy, 'approximate');
  assert.match(note, /^ The marker is at the city of Songyuan/);
  const [lon, lat] = PROJECTS['PRJ-CHN-jilin'].at;
  assert.ok(Math.hypot(lon - 124.8253, lat - 45.1419) < 0.01, 'its CO₂ project is at the same place');
});

test('the Prelude FLNG project is at the floating plant', () => {
  const { geometry, note } = placeField('au-field-prelude-flng', { type: 'Point', coordinates: [123.53817, -15.25392] });
  assert.deepEqual(geometry, { type: 'Point', coordinates: [123.3183, -13.7858] });
  assert.match(note, /floating plant/);
});

test('Abu Al Bukhoosh is at its platforms, north-east of Das Island', () => {
  const { geometry, note } = placeField('me-field-abu-al-bukhoosh', { type: 'Point', coordinates: [53.313, 24.422] });
  assert.deepEqual(geometry, { type: 'Point', coordinates: [53.156, 25.496] });
  assert.match(note, /platforms/);
});

test('Hassi Messaoud Nord is in the north of Hassi Messaoud, not among the Berkine fields', () => {
  const { geometry, note } = placeField('af-field-hassi-messaoud-nord', { type: 'Point', coordinates: [8.11, 31.13] });
  assert.deepEqual(geometry, { type: 'Point', coordinates: [6.05, 31.63] });
  assert.match(note, /northern part of the Hassi Messaoud field.*places it 20\d km away/);
});

test('every other field stays where it is', () => {
  const g = { type: 'Point', coordinates: [1, 2] };
  assert.deepEqual(placeField('asia-field-daqing', g), { geometry: g, accuracy: null, note: '' });
});

test('a field at a flare with its name says where the marker is and how far it was moved', () => {
  const { geometry, accuracy, note } = placeField('asia-field-fengcheng', { type: 'Point', coordinates: [84.64, 45.1] });
  assert.deepEqual(geometry, { type: 'Point', coordinates: [85.744, 46.154] });
  assert.equal(accuracy, 'approximate');
  assert.equal(note, ' The marker is at the gas flare that carries the field’s name; Global Energy Monitor places it 145 km away.');
});

test('an outline in the wrong province is replaced by a point', () => {
  const outline = { type: 'MultiPolygon', coordinates: [[[[-68.44, -45.95], [-68.43, -45.95], [-68.43, -45.94], [-68.44, -45.95]]]] };
  const { geometry, note } = placeField('sa-field-guanaco-neuque-n', outline);
  assert.deepEqual(geometry, { type: 'Point', coordinates: [-69.23, -38.867] });
  assert.match(note, /places it 79\d km away/);
});

test('a point that stands for many fields is said to be no position', () => {
  const middle = { type: 'Point', coordinates: [143.29988, -20.20629] };
  const crowded = crowdedPoints([...Array(12).fill(middle), { type: 'Point', coordinates: [1, 2] }, null]);
  const { geometry, accuracy, note } = placeField('au-field-alfredson', middle, crowded);
  assert.deepEqual([geometry, accuracy], [middle, 'unknown']);
  assert.match(note, /^ The position is not known: Global Energy Monitor puts 12 fields at this one point/);
  assert.equal(placeField('au-field-other', { type: 'Point', coordinates: [1, 2] }, crowded).note, '');
  assert.equal(crowdedPoints(Array(9).fill(middle)).size, 0, 'a few wells of one field can share a point');
});

test('oil sands projects in the middle of Alberta stand at their plants', () => {
  const middle = { type: 'Point', coordinates: [-115.0023, 54.881] };
  const { geometry, note } = placeField('ca-field-8870eeeee-athabasca-oil-asset', middle, crowdedPoints(Array(38).fill(middle)));
  assert.deepEqual(geometry.coordinates, [-110.83, 57.186]);
  assert.match(note, /^ The marker is at the project’s plant, as reported to Petrinex; Global Energy Monitor places it \d+ km away\.$/);
});

test('Queensland’s fields stand in the middle of their wells', () => {
  const { geometry, note } = placeField('au-field-mcnulty-qgc', { type: 'Point', coordinates: [143.29988, -20.20629] });
  assert.deepEqual(geometry.coordinates, [150.374, -26.707]);
  assert.match(note, /^ The marker is in the middle of the wells that carry the field’s name in Queensland’s register; Global Energy Monitor places it \d+ km away\.$/);
});
