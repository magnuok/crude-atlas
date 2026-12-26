import { test } from 'node:test';
import assert from 'node:assert/strict';
import { excelMonth, gasTable, meeiFields, newestPerYear, oilTable, postLinks, workbookOf } from './meei.mjs';

test('excelMonth', () => {
  assert.deepEqual(excelMonth(45658), { y: 2025, m: 1 });
  assert.deepEqual(excelMonth(46047), { y: 2026, m: 1 });
  assert.equal(excelMonth('AVG 2026'), null);
});

test('workbook links: newest per year', () => {
  const u = (n) => `https://www.energy.gov.tt/wp-content/uploads/x/${n}`;
  assert.deepEqual(workbookOf(u('MEEI-Consolidated-Monthly-Bulletins_January-June-2026-16-10-2026.xlsx')), { url: u('MEEI-Consolidated-Monthly-Bulletins_January-June-2026-16-10-2026.xlsx'), year: 2026, through: 6, name: 'MEEI-Consolidated-Monthly-Bulletins_January-June-2026-16-10-2026.xlsx' });
  assert.equal(workbookOf(u('MEEI-Consolidated-Monthly-Bulletins_January-December-2024-Ammended-28-Nov-2025.xlsx')).through, 12);
  assert.equal(workbookOf(u('MEEI-Consolidated-Monthly-Bulletins_January-June-2026.pdf')), null);
  const picked = newestPerYear([
    u('MEEI-Consolidated-Monthly-Bulletins_January-May-2026-01-09-2026.xlsx'),
    u('MEEI-Consolidated-Monthly-Bulletins_January-June-2026-16-10-2026.xlsx'),
    u('MEEI-Consolidated-Monthly-Bulletins_January-December-2025-06-02-2026.xlsx'),
  ]);
  assert.deepEqual(picked.map((w) => [w.year, w.through]), [[2025, 12], [2026, 6]]);
  assert.deepEqual(postLinks('<a href="https://www.energy.gov.tt/meei-consolidated-monthly-bulletins-2019/">x</a><a href="https://www.energy.gov.tt/other/">y</a>'), ['https://www.energy.gov.tt/meei-consolidated-monthly-bulletins-2019/']);
});

test('oilTable and gasTable', () => {
  const oil = oilTable([
    [' TABLE 1A - CRUDE OIL'],
    ['Month', 'SHELL', null, 'BPTT', 'SUBTOTAL', null, 'TOTAL'],
    [null, 'East Coast', 'Central Block', null, 'LAND', 'MARINE'],
    [46023, 800, 0, 4800, 1, 2, 5600],
    [46054, null, 10, 4700, 1, 2, 4710],
    ['AVG 2026', 800, 5, 4750],
  ]);
  assert.deepEqual(oil, [
    { company: 'SHELL', area: 'East Coast', y: 2026, m: 1, bpd: 800 },
    { company: 'BPTT', area: '', y: 2026, m: 1, bpd: 4800 },
    { company: 'SHELL', area: 'Central Block', y: 2026, m: 2, bpd: 10 },
    { company: 'BPTT', area: '', y: 2026, m: 2, bpd: 4700 },
  ]);
  const gas = gasTable([
    ['TABLE 3A'],
    ['COMPANY', 46047, 46078, 'AVG 2026'],
    ['BPTT', 1000, 0, 500],
    ['EOG ', 400, '-', 400],
    ['TOTAL', 1400, 0],
    ['Power Generation', 200, 200],
  ]);
  assert.deepEqual(gas, [{ company: 'BPTT', y: 2026, m: 1, mmscfd: 1000 }, { company: 'EOG', y: 2026, m: 1, mmscfd: 400 }]);
});

test('meeiFields spreads a company over its units', () => {
  const unit = (name, operator, hc, oil = 0, gas = 0) => ({ name, operator, hc, oil, gas });
  const a = unit('A', 'BP PLC', 'gas', 0, 300);
  const b = unit('B', 'BP PLC', 'gas', 0, 100);
  const c = unit('C', 'BP PLC', 'gas');
  const sold = unit('Soldado Main', 'EOG Resources Inc', 'oil and gas', 5, 1);
  const eog = unit('Toucan', 'EOG Resources Inc', 'gas', 0, 10);
  const lonely = unit('Calypso', 'Woodside Energy Group Ltd', 'gas');
  const gas = [1, 2, 3].map((m) => ({ company: 'BPTT', y: 2026, m, mmscfd: 1e6 / 28.3168 / 31 }));
  const oil = [
    { company: 'HPCL (Offshore)', area: '', y: 2026, m: 3, bpd: 6289.8 / 31 },
    { company: 'EOG', area: '', y: 2026, m: 3, bpd: 6289.8 / 31 },
    { company: 'HPCL (Land)', area: '', y: 2026, m: 3, bpd: 3100 },
  ];
  const plan = meeiFields({ oil, gas }, [a, b, c, sold, eog, lonely]);
  assert.equal(plan.to, '2026-03');
  assert.equal(plan.months, 3);
  const g = (u) => plan.reported.get(u).monthly.find((e) => e.m === 1).gas;
  // 1 GSm³ in January: A 300, B 100, C counts as the average (200) → 1/2, 1/6, 1/3
  assert.ok(Math.abs(g(a) - 0.5) < 1e-5);
  assert.ok(Math.abs(g(b) - 1 / 6) < 1e-5);
  assert.ok(Math.abs(g(c) - 1 / 3) < 1e-5);
  // Heritage's offshore oil is Soldado's; EOG's own oil goes to its other units, not to Soldado
  assert.equal(plan.reported.get(sold).monthly[0].oil, 0.001);
  assert.equal(plan.reported.get(eog).monthly[0].oil, 0.001);
  assert.deepEqual(plan.reported.get(lonely).companies, []);
  assert.equal(plan.reported.get(lonely).last12, 0);
  assert.deepEqual(plan.unmatched.map((u) => u.company), ['HPCL (Land)']);
  assert.ok(Math.abs(plan.unmatched[0].bpd - 3100 / 3) < 1e-9);
  // three months (31 + 28 + 31 days at January's rate) scaled to a year
  assert.ok(Math.abs(plan.reported.get(a).gas12 - (0.5 * (90 / 31) * 4)) < 1e-4);
});

test('a field that has not started gets nothing of its operator’s production', () => {
  const unit = (name, idle) => ({ name, operator: 'BP PLC', hc: 'gas', oil: 0, gas: 0, idle });
  const [cypre, ginger, kapok] = [unit('Cypre', false), unit('Ginger', true), unit('Kapok', false)];
  const plan = meeiFields({ oil: [], gas: [{ company: 'BPTT', area: '', y: 2026, m: 1, mmscfd: 1000 }] }, [cypre, ginger, kapok]);
  assert.equal(plan.reported.get(ginger).last12, 0);
  assert.ok(plan.reported.get(cypre).last12 > 0);
  assert.equal(plan.reported.get(cypre).last12, plan.reported.get(kapok).last12);
});
