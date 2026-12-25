import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeId, percentOwners } from './gemFields.mjs';

test('the operators’ parts of a field’s production (0–1) are owners’ shares in percent', () => {
  assert.deepEqual(percentOwners([{ company: 'A', share: 0.9413 }, { company: 'B', share: 0.0587 }, { company: 'C', share: 0.00001 }], (n) => `${n} Inc`), [{ company: 'A Inc', share: 94.13 }, { company: 'B Inc', share: 5.87 }]);
});

test('two fields of one name get ids of their own, also a third', () => {
  const fields = [{ npdid: 'cti-lindbergh' }];
  assert.equal(freeId('maskwa', '13497', fields), 'maskwa');
  assert.equal(freeId('cti-lindbergh', '13497', fields), 'cti-lindbergh-13497');
  fields.push({ npdid: 'cti-lindbergh-13497' });
  assert.equal(freeId('cti-lindbergh', '13497', fields), 'cti-lindbergh-13497-2');
});
