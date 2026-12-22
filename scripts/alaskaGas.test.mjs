import test from 'node:test';
import assert from 'node:assert/strict';
import { ALASKA_GAS, alaskaGasNote, alaskaGasPlan } from './alaskaGas.mjs';

const units = [
  { key: 'prudhoe', lat: 70.4, gas: 81.9 },
  { key: 'northstar', lat: 70.5, gas: 5.7 },
  { key: 'kenai', lat: 60.5, gas: 0.4 },
  { key: 'texas', lat: 31, gas: 200 },
];

test('North Slope gas is scaled so that Alaska adds up to its marketed production', () => {
  const plan = alaskaGasPlan(units);
  assert.deepEqual([...plan.keys], ['prudhoe', 'northstar']);
  assert.ok(Math.abs((81.9 + 5.7) * plan.factor + 0.4 - ALASKA_GAS.marketedBcm) < 1e-9);
  assert.ok(81.9 * plan.factor < 10);
});

test('nothing is scaled up, and nothing without North Slope gas', () => {
  assert.equal(alaskaGasPlan([{ key: 'a', lat: 70, gas: 1 }]), null);
  assert.equal(alaskaGasPlan([{ key: 'kenai', lat: 60, gas: 1 }, { key: 'texas', lat: 31, gas: 9 }]), null);
});

test('the note gives the estimate and what is counted', () => {
  const plan = alaskaGasPlan(units);
  assert.match(alaskaGasNote(plan, 81.9), /\(82 bcm a year\).*89 %.*counted here at 9\.\d bcm.*10 bcm in 2025/);
});
