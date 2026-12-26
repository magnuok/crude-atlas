import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockKey, eitiBlocks, eitiFields, FIELDS, KEPT_ESTIMATES, reportedFields, reportedNote } from './eiti.mjs';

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

const row = (project_name, year, barrels, commodity_name = 'Crude oil (2709)') => ({ project_name, year, commodity_name, production_volume: barrels, production_unit: barrels === null ? null : 'Barrels' });

test('reportedFields: each field’s latest year, under whatever name it is reported', () => {
  const { fields, unmatched } = reportedFields('Iraq', [
    row('WEST QURNA (PHASE 2)', 2020, 366 * 339_900), row('West Qurna 2', 2021, 365 * 400_100),
    row('Kirkuk Oil Field', 2020, 366 * 120_200),
    row('Rumaila Field', 2017, null),
    row('Rumaila', 2020, 366 * 1_391_900), row('Rumaila', 2020, 1e9, 'Natural gas (2711)'),
    row('Somewhere new', 2021, 365 * 5_000), row('Kumait Oil Field', 2020, 0),
  ]);
  assert.deepEqual([...fields].map(([id, f]) => [id, f.year, Math.round(f.kbd * 10) / 10]), [
    ['me-field-qurna-west-2', 2021, 400.1], ['me-field-kirkuk', 2020, 120.2], ['me-field-rumaila', 2020, 1391.9],
  ]);
  assert.ok(Math.abs(fields.get('me-field-qurna-west-2').oil - 23.218) < 0.01, 'million Sm³ a year');
  assert.deepEqual(unmatched, ['Somewhere new']);
});

test('reportedFields: two areas of a field in one year add up, a standstill gives no figure', () => {
  const { fields } = reportedFields('Iraq', [
    row('EAST BAGHDAD (SOUTH PART)', 2020, 366 * 14_000), row('East Baghdad - Al Rashidiya', 2020, 366 * 1_700),
    row('Amara Oil Field', 2018, 365 * 14_800), row('Amara Oil Field', 2020, 366 * 100),
  ]);
  assert.deepEqual([...fields].map(([id, f]) => [id, Math.round(f.kbd * 10) / 10]), [['me-field-east-baghdad', 15.7]]);
});

test('reportedFields: an estimate another source confirms is kept', () => {
  assert.equal(reportedFields('Iraq', [row('Artawi Oil Field', 2020, 366 * 9_000)]).fields.size, 0);
  const known = new Set(Object.values(FIELDS.iraq));
  for (const [id, why] of Object.entries(KEPT_ESTIMATES)) assert.ok(known.has(id) && /^https:/.test(why.url) && why.why.length > 20, id);
});

test('reportedNote: what the figure is, and which estimate it replaces', () => {
  const f = { country: 'Iraq', year: 2021, kbd: 400.06, oil: 23.2 };
  assert.equal(reportedNote(f, { oil: 2026, oilKbd: 969, gas: null }),
    'Oil is the production Iraq reported to the EITI (Extractive Industries Transparency Initiative) for 2021, 400,000 barrels a day, shown as a flat monthly profile. Global Energy Monitor\'s estimate for 2026, 969,000 barrels a day, is not used. There is no gas estimate.');
  assert.match(reportedNote(f, { oil: null, oilKbd: 0, gas: 2023 }), /monthly profile\. Gas is Global Energy Monitor's latest annual estimate \(2023\)\.$/);
});
