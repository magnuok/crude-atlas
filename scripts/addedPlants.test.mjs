import assert from 'node:assert/strict';
import test from 'node:test';
import { ADDED_PLANTS, addedPlants } from './addedPlants.mjs';

const listed = (name, country = 'QA') => ({ properties: { name, country } });

test('a plant OGIM lacks comes as a facility of its region, with its own source', () => {
  const [q3, q4] = addedPlants('me', []);
  assert.equal(q3.properties.id, 'me-facility-qatargas-3');
  assert.equal(q3.properties.kind, 'facility');
  assert.equal(q3.properties.category, 'lng');
  assert.equal(q3.properties.active, true);
  assert.equal(q3.properties.capacity, '1 026 MMcf/d (≈ 7.8 Mt/yr LNG)');
  assert.equal(q3.properties.src, undefined); // not OGIM's: its credit is `addedFrom`
  assert.match(q3.properties.addedFrom.url, /^https:/);
  assert.equal(q4.properties.name, 'Qatargas 4 Ras Laffan LNG Terminal');
  assert.equal(q3.geometry.type, 'Point');
});

test('other regions get none', () => assert.deepEqual(addedPlants('no', []), []));

test('a plant that OGIM has come to list is not added a second time', () => {
  const ids = addedPlants('me', [listed('Qatargas 3 Ras Laffan LNG Terminal'), listed('Qatargas 4', 'XX')]).map((f) => f.properties.id);
  assert.deepEqual(ids, ['me-facility-qatargas-4']);
});

test('every row has an id of its region, a place, a capacity and https sources; no id twice', () => {
  assert.equal(new Set(ADDED_PLANTS.map((r) => r.id)).size, ADDED_PLANTS.length);
  for (const r of ADDED_PLANTS) {
    assert.ok(r.id.startsWith(`${r.region}-facility-`), r.id);
    assert.ok(Math.abs(r.at[0]) <= 180 && Math.abs(r.at[1]) <= 90, r.id);
    assert.ok(r.mtpa > 0 && r.mtpa < 40, r.id);
    for (const s of [r.from, r.placeFrom]) assert.match(s.url, /^https:\/\//, r.id);
  }
});
