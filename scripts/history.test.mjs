// node --test scripts/history.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { energyProduction } from './eiaCore.mjs';
import { joinAtEia } from './historyCore.mjs';

const s = (series_id, name, data) => ({ series_id, name, data });

test('energyProduction: annual oil and gas production per area in TWh (quadrillion Btu × 293.071)', () => {
  const m = energyProduction([
    s('INTL.4415-1-NOR-QBTU.A', 'Total energy production from petroleum and other liquids, Norway, Annual', [['2024', 1], ['2023', '--']]),
    s('INTL.4413-1-NOR-QBTU.A', 'Total energy production from natural gas, Norway, Annual', [['2024', 2]]),
    s('INTL.4415-2-NOR-QBTU.A', 'Total energy consumption from petroleum and other liquids, Norway, Annual', [['2024', 9]]),
  ]);
  assert.deepEqual([...m.get('NOR').oil], [[2024, 293.071]]);
  assert.deepEqual([...m.get('NOR').gas], [[2024, 586.142]]);
});

test('energyProduction: a renumbered series (name does not match) is left out', () => {
  const m = energyProduction([s('INTL.4415-1-NOR-QBTU.A', 'Total energy consumption from coal, Norway, Annual', [['2024', 1]])]);
  assert.equal(m.get('NOR')?.oil?.size ?? 0, 0);
});

const map = (o) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));

test('joinAtEia: EIA from its first year, the older series scaled to meet it', () => {
  const r = joinAtEia(map({ 1978: 10, 1979: 10, 1980: 10, 1981: 10 }), map({ 1980: 12, 1981: 12, 1982: 13 }));
  assert.equal(r.joinYear, 1980);
  assert.equal(r.scale, 1.2);
  assert.deepEqual([...r.byYear], [[1978, 12], [1979, 12], [1980, 12], [1981, 12], [1982, 13]]);
});

test('joinAtEia: years after EIA\'s last year are dropped – EIA decides the end', () => {
  const r = joinAtEia(map({ 2023: 5, 2024: 5, 2025: 6 }), map({ 2023: 5, 2024: 5 }));
  assert.deepEqual([...r.byYear.keys()], [2023, 2024]);
});

test('joinAtEia: no EIA series keeps the older series as it is', () => {
  const r = joinAtEia(map({ 1950: 3, 1960: 4 }), undefined);
  assert.equal(r.joinYear, null);
  assert.deepEqual([...r.byYear], [[1950, 3], [1960, 4]]);
});

test('joinAtEia: an implausible ratio (definitions differ, tiny values) is not applied', () => {
  const r = joinAtEia(map({ 1979: 1, 1980: 1 }), map({ 1980: 5 }));
  assert.equal(r.scale, 1);
  assert.deepEqual([...r.byYear], [[1979, 1], [1980, 5]]);
});

test('joinAtEia: leading zeros in the EIA series (not reported yet) are skipped – the join is at the first positive year', () => {
  const r = joinAtEia(map({ 1982: 290, 1983: 365, 1984: 418, 1985: 456 }), map({ 1982: 0, 1983: 0, 1984: 448, 1985: 488, 1986: 535 }));
  assert.equal(r.joinYear, 1984);
  // overlap 1984–1985: (448 + 488) / (418 + 456)
  assert.equal(r.scale, 1.0709);
  assert.deepEqual([...r.byYear.keys()], [1982, 1983, 1984, 1985, 1986]);
  assert.equal(Math.round(r.byYear.get(1983)), 391);
});
