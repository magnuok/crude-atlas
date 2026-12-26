import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EIA_CALIBRATED, calNote, calSummary, isScaled, partCal, scaleTo } from './calibration.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('only the estimates from before the collapse are scaled, and never up', () => {
  const c = { staleBefore: 2019 };
  const r = scaleTo([{ oil: 80, year: 2015 }, { oil: 20, year: 2022 }], 60, c);
  near(r.factor, 0.5);
  assert.deepEqual([r.scaled, r.kept], [80, 20]);
  assert.equal(scaleTo([{ oil: 10, year: 2015 }], 60, c).factor, 1);
  assert.equal(scaleTo([{ oil: 10, year: 2015 }, { oil: 70, year: 2022 }], 60, c).factor, 0);
});

test('without a year every estimate is scaled, but no published figure', () => {
  const r = scaleTo([{ oil: 100, year: 2026 }, { oil: 20, year: 2024, fixed: true }], 70, {});
  near(r.factor, 0.5);
  assert.equal(isScaled({}, 2026), true);
  assert.equal(isScaled({ staleBefore: 2019 }, 2019), false);
  assert.equal(isScaled(null, 2015), false);
  assert.equal(isScaled({}, null), false);
});

test('a field’s parts do not count beside the field', () => {
  near(scaleTo([{ oil: 100, year: 2025 }, { oil: 90, year: 2025, part: true }], 50, {}).factor, 0.5);
});

test('a part never gets more than the field it is in', () => {
  const c = { factor: 0.4, why: 'old' };
  assert.deepEqual(partCal(c, 470, 188), { factor: 0.16, why: 'old' });
  assert.equal(partCal(c, 100, 188), c);
  assert.equal(partCal(c, 100, 0), c, 'the field has no oil estimate');
  assert.equal(partCal(null, 100, 50), null);
});

test('the note says why, by how much and to what', () => {
  const c = { why: 'a capacity', factor: 0.7, year: 2025, crudeKbd: 4051 };
  assert.match(calNote(c, 2026), /^ The oil estimate is a capacity and is scaled by 0\.7 here, .*in 2025 as the EIA reports it \(4051 kb\/d\) – the field's own figure today is not known\.$/);
  assert.match(calNote({ ...c, staleBefore: 2019 }, 2015), /not known; GEM's estimates from 2019 on are not scaled\.$/);
  assert.equal(calNote({ ...c, staleBefore: 2019 }, 2020), '');
  assert.equal(calNote(null, 2020), '');
});

test('every calibrated country has its code and a reason', () => {
  for (const [country, c] of Object.entries(EIA_CALIBRATED)) assert.ok(/^[A-Z]{3}$/.test(c.iso3) && c.why.length > 20, country);
  assert.equal(EIA_CALIBRATED.Algeria?.iso3, 'DZA');
});

test('the region’s note, with and without a year', () => {
  const c = { why: 'a capacity', factor: 0.7, year: 2025, crudeKbd: 4051 };
  assert.equal(calSummary('Iran', c), " Iran: GEM's oil estimates (a capacity) are scaled by 0.7 so that its fields add up to the EIA's crude oil production in 2025.");
  assert.match(calSummary('Libya', { ...c, staleBefore: 2021 }), /oil estimates from before 2021 \(a capacity\)/);
});
