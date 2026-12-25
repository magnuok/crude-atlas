import test from 'node:test';
import assert from 'node:assert/strict';
import { productionField } from '../shared/facilityField.ts';

test('a facility of a field shows that field’s production', () => {
  assert.deepEqual(productionField({ id: 'no-facility-364278', belongsToKind: 'FIELD', belongsToNpdid: 2053062 }, 'no'), { id: 'no-field-2053062', plant: false });
});

test('Melkøya belongs to no field, but all that Snøhvit produces is processed there', () => {
  assert.deepEqual(productionField({ id: 'no-facility-363441', belongsToKind: 'TUF', belongsToNpdid: 124383 }, 'no'), { id: 'no-field-2053062', plant: true });
});

test('a plant that takes parts of many fields shows none', () => {
  assert.equal(productionField({ id: 'no-facility-286169', belongsToKind: 'TUF', belongsToNpdid: 1 }, 'no'), null, 'Kårstø');
  assert.equal(productionField({ id: 'x', belongsToKind: 'FIELD', belongsToNpdid: null }, 'no'), null);
});
