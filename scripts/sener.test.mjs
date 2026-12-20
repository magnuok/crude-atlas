import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvLinks, fieldKey, gemBase, mergeFiles, monthlyOf, senerCsv, senerFields } from './sener.mjs';

const HEADER = 'tipo_contractual,denominacion,nombre_campo,nombre_pozo,fecha,produccion_petroleo_bls,produccion_condensado_bls,produccion_agua_bls,gas_asociado_mmpc,gas_no_asociado_mmpc';
const csv = (...rows) => [HEADER, ...rows].join('\n');

test('senerCsv reads rows, BOM and missing values', () => {
  const rows = senerCsv(`\uFEFF${csv(
    'Asignación,A-0203-CAMPO MALOOB,MALOOB,MALOOB-101,2026-01-01,31000,0.0,500,10.5,0.0',
    'Contrato,CNH-R01-L03-A2/2015,BENAVIDES,BENAVIDES-16,2026-01-01,0.0,,8.1,0.0,1.85',
    ',,,,,,,,,',
  )}\n`);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { type: 'Asignación', contract: 'A-0203-CAMPO MALOOB', field: 'MALOOB', well: 'MALOOB-101', y: 2026, m: 1, oil: 31000, cond: 0, water: 500, gas: 10.5 });
  assert.equal(rows[1].gas, 1.85);
  assert.equal(rows[1].cond, 0);
  assert.throws(() => senerCsv('a,b,c\n1,2,3'), /column "tipo_contractual" missing/);
});

test('mergeFiles: a later file replaces the months it publishes again', () => {
  const r = (well, m, oil) => ({ type: 'Asignación', contract: 'A', field: 'F', well, y: 2026, m, oil, cond: 0, water: 0, gas: 0 });
  const merged = mergeFiles([
    { name: 'mar.csv', rows: [r('W1', 3, 50), r('W1', 2, 99)] },
    { name: 'ene_feb.csv', rows: [r('W1', 1, 10), r('W1', 2, 20), r('W2', 2, 5)] },
  ]);
  const at = (well, m) => merged.find((x) => x.well === well && x.m === m)?.oil;
  // mar.csv is the newer file: its February replaces ene_feb's (W2's February goes with it)
  assert.equal(at('W1', 1), 10);
  assert.equal(at('W1', 2), 99);
  assert.equal(at('W2', 2), undefined);
  assert.equal(at('W1', 3), 50);
});

test('names and links', () => {
  assert.equal(fieldKey('El Treinta'), fieldKey('ELTREINTA'));
  assert.equal(fieldKey('Ébano'), 'EBANO');
  assert.equal(gemBase('Maloob Oil and Gas Field (federal offshore, Mexico)'), 'Maloob');
  assert.equal(gemBase('Ébano Chapacao Oil and Gas Field (Veracruz, Mexico)'), 'Ébano Chapacao');
  assert.deepEqual(csvLinks('<a href="https://repodatos.atdt.gob.mx/x/a.csv">a</a> <a href="https://repodatos.atdt.gob.mx/x/a.csv">b</a> <a href="/y.pdf">'), ['https://repodatos.atdt.gob.mx/x/a.csv']);
});

test('monthlyOf converts barrels and million cubic feet', () => {
  const [e] = monthlyOf([{ y: 2026, m: 1, oil: 6289.8, cond: 6289.8, water: 0, gas: 1000 / 28.3168 }]);
  assert.equal(e.oil, 0.001);
  assert.equal(e.cond, 0.001);
  // 35.3 MMcf = 1 million m³ = 0.001 GSm³
  assert.equal(e.gas, 0.001);
  assert.equal(e.oe, 0.003);
});

test('senerFields matches GEM units, scales a short series and keeps duplicates out', () => {
  const row = (field, m, oil, gas = 0, type = 'Asignación', contract = 'A-1') => ({ type, contract, field, well: `${field}-1`, y: 2026, m, oil, cond: 0, water: 0, gas });
  const rows = [
    ...[1, 2, 3].map((m) => row('MALOOB', m, 6289.8 * 1000)),
    row('EBANO', 3, 6289.8, 0, 'Contrato', 'CNH-X'),
    row('RIBEREÑO', 3, 6289.8),
    row('SEJKAN', 3, 6289.8 * 30),
  ];
  const maloob = { PipelineName: 'Maloob Oil and Gas Field (federal offshore, Mexico)' };
  const ebano = { PipelineName: 'Ébano Chapacao Oil and Gas Field (Veracruz, Mexico)' };
  const rib1 = { PipelineName: 'Ribereno Oil and Gas Field (Campeche, Mexico)' };
  const rib2 = { PipelineName: 'Ribereño Oil and Gas Field (Mexico)' };
  const akal = { PipelineName: 'Akal Oil and Gas Field (federal offshore, Mexico)' };
  const plan = senerFields(rows, [maloob, ebano, rib1, rib2, akal]);
  assert.equal(plan.to, '2026-03');
  assert.equal(plan.months, 3);
  const m = plan.reported.get(maloob);
  // 3 × 1 MSm³ over 3 months → 12 MSm³ a year
  assert.equal(m.oil12, 12);
  assert.equal(m.operator, 'Petróleos Mexicanos');
  assert.equal(plan.reported.get(ebano).operator, null);
  assert.deepEqual(plan.reported.get(ebano).contracts, ['CNH-X']);
  assert.equal(plan.reported.get(rib1).rows.length, 1);
  assert.equal(plan.reported.get(rib2).rows.length, 0);
  assert.equal(plan.reported.get(rib2).listed, true);
  // a unit SENER has no field for: reported, with no production
  assert.equal(plan.reported.get(akal).rows.length, 0);
  assert.equal(plan.reported.get(akal).listed, false);
  assert.equal(plan.reported.get(akal).oil12, 0);
  assert.deepEqual(plan.unmatched.map((u) => u.field), ['SEJKAN']);
  assert.ok(Math.abs(plan.unmatched[0].bpd - (6289.8 * 30) / (3 * 30.44)) < 1e-6);
});
