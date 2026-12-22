// Run: node --test scripts/years.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { completeThrough, chartYears, unfinishedYear } from '../src/lib/yearsCore.mjs';

const now = new Date('2026-12-22T00:00:00Z');

test('completeThrough: the last year every monthly source has reported in full', () => {
  assert.equal(completeThrough(['2026-09'], now), 2025);
  assert.equal(completeThrough(['2025-12'], now), 2025);
  assert.equal(completeThrough(['2026-09', '2026', '2025'], now), 2025);
  // December reported, seen in the new year
  assert.equal(completeThrough(['2026-12', '2026'], new Date('2027-02-20T00:00:00Z')), 2026);
  // one source is done with 2026, the other is not
  assert.equal(completeThrough(['2026-12', '2026-10'], new Date('2027-02-20T00:00:00Z')), 2025);
});

test('completeThrough: a year that is still running is never complete, even in annual figures', () => {
  assert.equal(completeThrough(['2026'], now), 2025);
  assert.equal(completeThrough(['2024'], now), 2025); // nothing to cut: annual sources only lag
  assert.equal(completeThrough([], now), 2025);
});

test('unfinishedYear: the last year of a series that is still being reported', () => {
  assert.deepEqual(unfinishedYear('2026-09', 9, now), { y: '2026', months: 9 });
  assert.equal(unfinishedYear('2025-12', 12, now), null);
  // a field that shut down long ago ended in mid-year: that year is finished
  assert.equal(unfinishedYear('2004-06', 6, now), null);
  assert.equal(unfinishedYear(undefined, 0, now), null);
  // the first year of a field that came on stream in October, reported to December
  assert.equal(unfinishedYear('2025-12', 3, now), null);
});

test('chartYears: volumes leave the unfinished year out, rates keep it', () => {
  const rows = [{ t: '2024' }, { t: '2025' }, { t: '2026' }];
  const last = { y: '2026', months: 9 };
  assert.deepEqual(chartYears(rows, last, true).map((r) => r.t), ['2024', '2025']);
  assert.equal(chartYears(rows, last, false).length, 3);
  assert.equal(chartYears(rows, null, true).length, 3);
  // the only year there is stays
  assert.equal(chartYears([{ t: '2026' }], last, true).length, 1);
});
