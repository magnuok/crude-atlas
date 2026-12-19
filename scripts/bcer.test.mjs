import assert from 'node:assert/strict';
import test from 'node:test';
import { bcerCsv, bcFields, csvLine, dms, lastCompleteMonth, operatorName, productionByArea } from './bcer.mjs';

const csv = (title, header, rows) => Buffer.from([`"${title}"`, header.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\r\n'), 'latin1');
const PROD_HEADER = ['Wa_num', 'Compltn_event_seq', 'Prod_period', 'UWI', 'Area_code', 'Formtn_code', 'Pool_seq', 'Gas_prod_vol (e3m3)', 'Oil_prod_vol (m3)', 'Water_prod_vol (m3)', 'Cond_prod_vol (m3)', 'Prod_days ', 'Gas_prod_cum (e3m3)', 'Oil_prod_cum (m3)', 'Water_prod_cum (m3)', 'Cond_prod_cum (m3)', 'Project_code'];
const prod = (wa, period, area, gas, oil, water, cond) => [wa, '00', period, 'UWI', area, '5000', 'A', gas, oil, water, cond, '30', 0, 0, 0, 0, '00'];

test('csvLine and bcerCsv: quoted values, the title line, trimmed header names', () => {
  assert.deepEqual(csvLine('"a","b, c","",""""\r'), ['a', 'b, c', '', '"']);
  const t = bcerCsv(csv('AREA FILE', ['Area Code ', 'Area Desc'], [['9021', 'HERITAGE']]));
  assert.deepEqual(t.header, ['Area Code', 'Area Desc']);
  assert.deepEqual([...t.rows()], [['9021', 'HERITAGE']]);
  assert.throws(() => t.col('Nope'), /no "Nope" column/);
});

test('dms: the packed NAD83 degrees-minutes-seconds of wells.csv', () => {
  assert.equal(dms('56465142'), 56.78095);
  assert.equal(dms('121561601', true), -121.93778);
  assert.equal(dms(''), null);
});

test('operatorName: legal forms off, capitals tamed', () => {
  assert.equal(operatorName('Tourmaline Oil Corp.'), 'Tourmaline Oil');
  assert.equal(operatorName('Ovintiv Canada ULC'), 'Ovintiv Canada');
  assert.equal(operatorName('VERMILION ENERGY INC.'), 'Vermilion Energy');
  assert.equal(operatorName(''), null);
});

test('productionByArea, lastCompleteMonth and bcFields: one field per area, operators by share, storage left out', () => {
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const p = `2025${String(m).padStart(2, '0')}`;
    rows.push(prod('1', p, '9021', 3000, 0, 10, 100)); // operator A
    rows.push(prod('2', p, '9021', 1000, 0, 0, 0)); // operator B
    rows.push(prod('3', p, '0200', 500, 0, 0, 0)); // storage withdrawals
  }
  rows.push(prod('1', '201501', '9021', 99, 0, 0, 0)); // before FIRST_YEAR
  rows.push(prod('1', '202601', '9021', 10, 0, 0, 0)); // late reports: a short newest month
  const operatorOf = (wa) => ({ 1: 'A', 2: 'B', 3: 'S' })[wa];
  const areas = productionByArea([csv('ZONE_PRD FILE', PROD_HEADER, rows)], { operatorOf, skip: (op) => op === 'S' });
  assert.deepEqual([...areas.keys()], ['9021']);
  const to = lastCompleteMonth(areas);
  assert.equal(to, 2025 * 12 + 11);
  const outline = { type: 'Polygon', coordinates: [[[-121, 56], [-120, 56], [-120, 57], [-121, 56]]] };
  const [f] = bcFields(areas, {
    names: new Map([['9021', 'HERITAGE']]),
    operators: new Map([['A', 'Ovintiv Canada ULC'], ['B', 'ARC Resources Ltd.']]),
    outlines: new Map([['9021', outline]]),
    wellsAt: new Map(),
    to,
  });
  assert.equal(f.name, 'HERITAGE');
  assert.equal(f.geometry, outline);
  assert.equal(f.to, '2025-12');
  assert.equal(f.monthly.length, 12); // the short January 2026 is cut
  assert.equal(f.gas12, 0.048); // 4000 e3m3 a month = 0.004 GSm³
  assert.equal(f.cond12, 0.0012);
  assert.deepEqual(f.operators, [ // gas + condensate: 3100 against 1000 e3m3 a month
    { company: 'Ovintiv Canada', share: 75.61 }, { company: 'ARC Resources', share: 24.39 }]);
  assert.equal(f.wells, 2);
});

test('bcFields: an area without an outline sits at the median of its wells', () => {
  const rows = [prod('1', '202501', '9000', 10, 0, 0, 0), prod('2', '202501', '9000', 10, 0, 0, 0), prod('3', '202501', '9000', 10, 0, 0, 0)];
  const areas = productionByArea([csv('ZONE_PRD FILE', PROD_HEADER, rows)]);
  const [f] = bcFields(areas, { names: new Map(), operators: new Map(), outlines: new Map(), wellsAt: new Map([['1', [-121, 56]], ['2', [-120, 57]], ['3', [-119, 58]]]), to: 2025 * 12 });
  assert.deepEqual(f.geometry, { type: 'Point', coordinates: [-120, 57] });
  assert.equal(f.name, 'Area 9000');
  assert.equal(f.outline, false);
});
