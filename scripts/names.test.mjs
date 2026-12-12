import { test } from 'node:test';
import assert from 'node:assert/strict';
import { niceName, niceText, niceOperator, sameName } from '../src/lib/names.mjs';

test('niceName', () => {
  assert.equal(niceName('EDVARD GRIEG'), 'Edvard Grieg');
  assert.equal(niceName('JOHAN SVERDRUP P1'), 'Johan Sverdrup P1');
  assert.equal(niceName('ÅSGARD B'), 'Åsgard B');
  assert.equal(niceName('NORNE FPSO'), 'Norne FPSO');
  assert.equal(niceName('TOR II'), 'Tor II');
  assert.equal(niceName('HEIDRUN-TLP'), 'Heidrun-TLP');
  assert.equal(niceName('Brent Charlie'), 'Brent Charlie');
  assert.equal(niceName('A'), 'A');
  assert.equal(niceName('JOHAN SVERDRUP RP'), 'Johan Sverdrup RP');
  assert.equal(niceName('AL SHAHEEN'), 'Al Shaheen');
  assert.equal(niceName('16" Gas EDVARD GRIEG, SAGE-T'), '16" Gas Edvard Grieg, Sage-T');
  assert.equal(niceName('Oil export (FPSO to OTS)'), 'Oil export (FPSO to OTS)');
});

test('niceText', () => {
  assert.equal(niceText('IN SERVICE'), 'In service');
  assert.equal(niceText('ONSHORE FACILITY'), 'Onshore facility');
  assert.equal(niceText('JACKET 4 LEGS'), 'Jacket 4 legs');
  assert.equal(niceText('FPSO'), 'FPSO');
  assert.equal(niceText('Producing'), 'Producing');
});

test('niceOperator', () => {
  assert.equal(niceOperator('North Sea Midstream Partners [100.00%]'), 'North Sea Midstream Partners');
  assert.equal(niceOperator('Shell [50.00%], Esso [50.00%]'), 'Shell 50 %, Esso 50 %');
  assert.equal(niceOperator('Aker BP ASA'), 'Aker BP ASA');
});

test('sameName', () => {
  assert.ok(sameName('EDVARD GRIEG', 'Edvard Grieg'));
  assert.ok(!sameName('JOHAN SVERDRUP P1', 'Johan Sverdrup'));
  assert.ok(!sameName('', ''));
});
