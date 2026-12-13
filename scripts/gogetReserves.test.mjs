import assert from 'node:assert/strict';
import test from 'node:test';
import { classOf, gogetReserves, reservesOf } from './gogetReserves.mjs';

const HEAD = ['Unit ID', 'Unit Name', 'Country/Area', 'Fuel description', 'Reserves classification', 'Quantity', 'Units', 'Quantity (converted)', 'Units (converted)', 'Data Year'];
const row = (id, fuel, cls, value, unit, year) => [id, 'x', 'y', fuel, cls, null, null, value, unit, year];
const about = [[], ['Global Oil and Gas Extraction Tracker - March 2026'], ['Copyright © Global Energy Monitor.']];

test('classOf: reserve classes ranked, in-place volumes and resources left out', () => {
  assert.equal(classOf('Remaining reserves').label, 'Remaining reserves');
  assert.equal(classOf('remaining recoverable reserves').label, 'Remaining reserves');
  assert.equal(classOf('2P reserves').label, '2P reserves');
  assert.equal(classOf('proven reserves').label, '1P (proved) reserves');
  assert.equal(classOf('А + В1 + С1').label, 'A+B1+C1 reserves'); // Cyrillic letters
  assert.equal(classOf('reserves').label, 'Reserves');
  assert.ok(classOf('remaining reserves').rank < classOf('2p reserves').rank);
  for (const c of ['volume in place', 'EUR', 'original oil in place', 'economic resources (PGI)', '2C contingent resources', 'geological reserves', 'B2 + C2', '7F'])
    assert.equal(classOf(c), null, c);
});

test('reservesOf: per fuel the newest year, then the best class of that year', () => {
  const r = reservesOf([
    row('L1', 'oil', '1P reserves', 50, 'million bbl', 2024),
    row('L1', 'oil', '2P reserves', 80, 'million bbl', 2024),
    row('L1', 'gas', 'remaining reserves', 12000, 'million m³', 2021),
    row('L1', 'oil', 'remaining reserves', 99, 'million bbl', 2019),
    row('L1', 'oil', 'oil in place', 900, 'million bbl', 2025),
  ]);
  assert.deepEqual(r, [
    { fuel: 'Oil', value: 80, unit: 'million bbl', label: '2P reserves', year: 2024 },
    { fuel: 'Gas', value: 12, unit: 'bcm', label: 'Remaining reserves', year: 2021 },
  ]);
});

test('reservesOf: a fuel is not lost when another fuel of the same year has a better class (Safaniya)', () => {
  const r = reservesOf([row('L4', 'gas', 'remaining reserves', 151779.12, 'million m³', 2019), row('L4', 'oil', 'recoverable reserves', 37000, 'million bbl', 2019)]);
  assert.deepEqual(r.map((x) => [x.fuel, x.label]), [['Gas', 'Remaining reserves'], ['Oil', 'Reserves']]);
});

test('reservesOf: fuels named consistently, parts summed, empty values and unknown units dropped, nothing left → null', () => {
  const r = reservesOf([
    row('L2', 'associated gas', 'reserves', 2000, 'million m³', 2023),
    row('L2', 'nonassociated gas', 'reserves', 500, 'million m³', 2023),
    row('L2', 'gas condensate', 'reserves', 3.25, 'million bbl', 2023),
    row('L2', 'hydrocarbons', 'reserves', 40, 'million boe', 2023),
    row('L2', 'NGL', 'reserves', 0, 'million bbl', 2023),
    row('L2', 'oil', 'reserves', 7, 'million tonnes', 2023),
  ]);
  assert.deepEqual(r.map(({ fuel, value, unit }) => ({ fuel, value, unit })), [
    { fuel: 'Gas', value: 2.5, unit: 'bcm' },
    { fuel: 'Condensate', value: 3.25, unit: 'million bbl' },
    { fuel: 'Total', value: 40, unit: 'million boe' },
  ]);
  assert.equal(reservesOf([row('L3', 'oil', 'EUR', 10, 'million bbl', 2023)]), null);
});

test('gogetReserves: one entry per unit with reserves, and the release from the About sheet', () => {
  const sheets = new Map([
    ['About', about],
    ['Field-level reserves data', [HEAD, row('L1', 'oil', '2P reserves', 80, 'million bbl', 2024), row('L2', 'oil', 'EUR', 5, 'million bbl', 2024), row('L3', 'gas', 'remaining reserves', 1000, 'million m³', 2022)]],
  ]);
  const out = gogetReserves(sheets);
  assert.equal(out.release, 'March 2026');
  assert.deepEqual(Object.keys(out.units), ['L1', 'L3']);
  assert.deepEqual(out.units.L3, [{ fuel: 'Gas', value: 1, unit: 'bcm', label: 'Remaining reserves', year: 2022 }]);
});

test('gogetReserves: columns found by name, so a reordered sheet still reads', () => {
  const head = ['Data Year', 'Unit ID', 'Units (converted)', 'Quantity (converted)', 'Reserves classification', 'Fuel description'];
  const sheets = new Map([['About', about], ['Field-level reserves data', [head, [2024, 'L9', 'million bbl', 12, '1P reserves', 'oil']]]]);
  assert.deepEqual(gogetReserves(sheets).units.L9, [{ fuel: 'Oil', value: 12, unit: 'million bbl', label: '1P (proved) reserves', year: 2024 }]);
});
