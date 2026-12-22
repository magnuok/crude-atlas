import test from 'node:test';
import assert from 'node:assert/strict';
import { monthIndex } from './lib.mjs';
import { lastCompleteMonth } from './fetch-nsta.mjs';

/** PPRS rows of 2026: { month: [offshore units, onshore units] } */
const reports = (months) => Object.entries(months).flatMap(([m, [offshore, onshore]]) => [
  ...Array(offshore).fill({ PERIODYR: '2026', PERIODMNTH: m, LOCATION: 'Offshore' }),
  ...Array(onshore).fill({ PERIODYR: '2026', PERIODMNTH: m, LOCATION: 'Onshore' }),
]);

test('the last complete month: onshore units that report later do not hold the offshore month back', () => {
  // NSTA on 22 December 2026: September had every offshore unit but one, and no onshore ones yet
  assert.equal(lastCompleteMonth(reports({ 6: [251, 65], 7: [251, 65], 8: [250, 65], 9: [250, 0] })), monthIndex(2026, 9));
});

test('the last complete month: one that part of the offshore units have reported waits', () => {
  assert.equal(lastCompleteMonth(reports({ 5: [251, 65], 6: [251, 65], 7: [251, 65], 8: [250, 65], 9: [180, 65] })), monthIndex(2026, 8));
});
