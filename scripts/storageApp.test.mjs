import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storageAlso, storagePoint } from '../shared/storageCore.ts';

test('every area has a marker, at its own position', () => {
  assert.deepEqual(storagePoint({ at: [3.5, 60.4] }), { type: 'Point', coordinates: [3.5, 60.4] });
  assert.equal(storagePoint({}), null);
});

test('the words an area is also found by: licence, operator, the licence a Dutch area is part of', () => {
  assert.equal(storageAlso({ name: 'Northern Lights', licence: 'EL001', operator: 'Northern Lights JV DA' }), 'EL001 Northern Lights JV DA');
  assert.equal(storageAlso({ name: 'K08a', licence: 'K08a', part: 'K08a, K10a & K17a' }), 'K08a, K10a & K17a');
  assert.equal(storageAlso({ name: 'Sleipner' }), '');
});
