import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDLE_REVIEWED, PRODUCES, isIdle, leftOut } from './idleFields.mjs';

test('a field the source does not list as operating is idle', () => {
  for (const s of ['mothballed', 'abandoned', 'decommissioning', 'cancelled', 'discovered', 'in-development', 'exploration', 'underground gas storage']) assert.equal(isIdle(s), true, s);
  // no status is no statement
  for (const s of ['operating', 'Operating', 'not found', '', null, undefined]) assert.equal(isIdle(s), false, String(s));
});

test('its estimate is left out, unless other sources say it produces', () => {
  assert.equal(leftOut('sa-field-loran-1-gas-phase', 'mothballed'), true);
  assert.equal(leftOut('me-field-shah', 'mothballed'), false);
  assert.equal(leftOut('me-field-ghawar', 'operating'), false);
});

test('every reviewed field says why, and is in one list only', () => {
  for (const [id, why] of [...Object.entries(PRODUCES), ...Object.entries(IDLE_REVIEWED)]) assert.ok(/^[a-z]{2,4}-field-/.test(id) && why.length > 10, id);
  assert.deepEqual(Object.keys(PRODUCES).filter((id) => id in IDLE_REVIEWED), []);
});
