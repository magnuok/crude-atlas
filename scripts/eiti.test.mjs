import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockKey, eitiBlocks, eitiFields } from './eiti.mjs';

test('blockKey', () => {
  assert.equal(blockKey('Bloco 15/06'), '15/06');
  assert.equal(blockKey('Bloco 14 K'), '14K');
  assert.equal(blockKey('Block 14K'), '14K');
  assert.equal(blockKey('Bloco 0'), '0');
  assert.equal(blockKey('FS/FST'), 'FS/FST');
  assert.equal(blockKey('Angola LNG'), null);
});

test('eitiBlocks: the latest year, barrels and Sm³ o.e. converted', () => {
  const row = (year, project_name, commodity_name, production_volume, production_unit) => ({ year, project_name, commodity_name, production_volume, production_unit });
  const { year, blocks } = eitiBlocks([
    row(2021, 'Bloco 17', 'Crude oil (2709)', 1e9, 'Barrels'),
    row(2022, 'Bloco 17', 'Crude oil (2709)', 6.2898e6, 'Barrels'),
    row(2022, 'Bloco 17', 'Natural gas (2711)', 2e6, 'Sm3 o.e.'),
    row(2022, 'Angola LNG', 'Natural gas (2711)', 5e7, 'Barrels'),
    row(2022, 'Bloco 0', 'Crude oil (2709)', null, 'Barrels'),
  ]);
  assert.equal(year, 2022);
  assert.deepEqual([...blocks], [['17', { name: 'Bloco 17', oil: 1, gas: 2 }]]);
});

test('eitiFields: blocks over their fields, scaled to the total today', () => {
  const unit = (name, owners, status, oil = 0, gas = 0) => ({ name, owners, status, oil, gas });
  const own17 = 'TotalEnergies EP Angola SA [38%]; Esso Exploration Angola (Block 17) Ltd [32%]';
  const block = unit('Block 17 Oil and Gas Project (Angola)', own17, 'not found', 18, 4);
  const dalia = unit('Dalia-Camelia Oil Field (Angola)', own17, 'operating', 3);
  const rosa = unit('Rosa Oil Field (Angola)', own17.replace('38%', '40%'), 'operating', 1);
  const clov = unit('CLOV Oil Field (Angola)', own17, 'operating');
  const dalia3 = unit('Dalia 3 Oil Phase (Angola)', own17, 'in-development');
  const kaombo = unit('Kaombo Oil and Gas Project (Angola)', 'Sonangol EP [30%]', 'operating', 7);
  const gp = unit('Greater Plutonio Oil and Gas Project (Angola)', 'BP PLC [46%]', 'operating', 5);
  const plutonio = unit('Plutonio Oil Field (Angola)', 'Sonangol Sinopec International Ltd [37.72%]', 'operating');
  const other = unit('Quiluma/Maboqueiro Gas Field (Angola)', 'Azule Energy Holdings Ltd [37.4%]', 'operating', 0, 1);
  const blocks = new Map([['17', { name: 'Bloco 17', oil: 8, gas: 1 }], ['32', { name: 'Bloco 32', oil: 2, gas: 0 }], ['18', { name: 'Bloco 18', oil: 1, gas: 0 }], ['FST', { name: 'FST', oil: 1, gas: 0 }]]);
  const plan = eitiFields({ country: 'Angola', year: 2022, blocks }, [block, dalia, rosa, clov, dalia3, kaombo, gp, plutonio, other], { oil: 6, gas: 2, year: 2025 });
  assert.deepEqual(plan.factor, { oil: 0.5, gas: 2 });
  assert.equal(plan.to, '2025-12');
  const r = (u) => plan.reported.get(u);
  // Block 17: 8 × 0.5 = 4 MSm³ oil over Dalia 3, Rosa 1 (its owners' shares differ, the owners do not), CLOV the average 2
  assert.equal(r(dalia).oil12, 2);
  assert.equal(r(clov).oil12, 1.333333);
  assert.equal(r(block).oil12, 0);
  assert.equal(r(block).role, 'project');
  assert.equal(r(dalia3).role, 'idle');
  assert.equal(r(dalia).gas12, 1);
  assert.equal(r(dalia).monthly.length, 12);
  assert.equal(r(kaombo).oil12, 1);
  // Greater Plutonio stands for Block 18: its field carries the block
  assert.equal(r(gp).oil12, 0);
  assert.equal(r(plutonio).oil12, 0.5);
  // not in a block: GEM's estimate stays
  assert.equal(plan.reported.has(other), false);
  assert.deepEqual(plan.unmatched.map((b) => b.block), ['FST']);
});
