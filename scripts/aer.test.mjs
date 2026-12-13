import assert from 'node:assert/strict';
import test from 'node:test';
import { rk } from './xls.mjs';
import { MINES, aerFields, approvalOf, operatorName, st39Mines, st53Schemes } from './aer.mjs';

test('rk: the four encodings of an Excel RK number', () => {
  // integer, integer / 100, float, float / 100
  assert.equal(rk((123 << 2) | 2), 123);
  assert.equal(rk((-5 << 2) | 2), -5);
  assert.equal(rk((12345 << 2) | 3), 123.45);
  const buf = Buffer.alloc(8);
  buf.writeDoubleLE(1.5);
  assert.equal(rk(buf.readUInt32LE(4) & 0xfffffffc), 1.5);
  assert.equal(rk((buf.readUInt32LE(4) & 0xfffffffc) | 1), 0.015);
});

const months = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', '2026'];
const blank = Array(14).fill('');
const st39 = [
  ['VAR0800', '', '', '', 'ST39 Alberta Mineable Oil Sands Plant Statistics'],
  ['', '', '', '', 'Production Month/Year: August 2026'],
  ['Aux Sable Canada Ltd. - ABOS0117863 AUX SABLE HEARTLAND OFFGAS PLANT', ...blank.slice(1)],
  ['Crude Bitumen (m³)', ...blank.slice(1)],
  months,
  ['Production', 5, 5, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 40],
  ['Canadian Natural Resources Limited - ABOS0093231 CNRL HORIZON OIL SANDS PROJECT', ...blank.slice(1)],
  ['Oil Sands (tonnes)', ...blank.slice(1)],
  months,
  ['Mined', 9, 9, 9, 9, 9, 9, 9, 9, 0, 0, 0, 0, 72],
  ['Crude Bitumen (m³)', ...blank.slice(1)],
  months,
  ['Opening Inventory', 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1],
  ['Production', 1500000, 1400000, 1450000, 1500000, 1600000, 1500000, 1600000, 1700000, 0, 0, 0, 0, 12250000],
  ['Synthetic Crude Oil (m³)', ...blank.slice(1)],
  months,
  ['Production', 7, 7, 7, 7, 7, 7, 7, 7, 0, 0, 0, 0, 56],
];

test('st39Mines: bitumen production of the plants that mine oil sands, by month', () => {
  const mines = st39Mines(st39);
  assert.equal(mines.length, 1); // the offgas plant mines nothing
  assert.equal(mines[0].facility, 'ABOS0093231');
  assert.equal(mines[0].name, 'CNRL HORIZON OIL SANDS PROJECT');
  assert.equal(mines[0].operator, 'Canadian Natural Resources Limited');
  assert.equal(mines[0].monthly.length, 8); // months not yet reported (0) are left out
  assert.deepEqual(mines[0].monthly[0], { y: 2026, m: 1, m3: 1500000 });
});

const st53 = [
  ['', '', '', 'ST-53 2026 Alberta In Situ Oil Sands Production Summary'],
  ['October 2026'],
  [],
  ['', '', '', '', '', '', 'Crude Bitumen Production (m³/day)'],
  ['Operator', 'Scheme Name', 'Area', '', 'Approval Number', 'Recovery Method', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', '', 'Nov', 'Dec', 'Monthly Average'],
  ['Imperial Oil Resources Limited', 'Cold Lake', 'Cold Lake', '', '8558III', 'Commercial-CSS', 25000, 26000, 25800, 24800, 23500, 25500, 25000, 25000, 25000, 25000, '', '', '', 25060],
  ['Cenovus Energy Inc.', 'Sunrise', 'Athabasca', '', '10419LLL¹', 'Commercial-SAGD', 9500, 9500, 8000, 9400, 10500, 10100, 10000, 10000, 10000, 10000, '', '', '', 9700],
  ['Cenovus Energy Inc.', 'Sunrise East', 'Athabasca', '', '10419MM', 'Commercial-SAGD', 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, '', '', '', 100],
  ['- Conventional Bitumen production consists of wells in the oil sands areas that are not included in a scheme'],
];

test('st53Schemes: daily rates per approval (several rows of one approval added up), the year from the title', () => {
  const s = st53Schemes(st53);
  assert.deepEqual(s.map((x) => x.approval), ['8558', '10419']);
  const sunrise = s[1];
  assert.equal(sunrise.name, 'Sunrise');
  assert.equal(sunrise.operator, 'Cenovus Energy Inc.');
  assert.equal(sunrise.monthly.length, 10);
  assert.deepEqual(sunrise.monthly[0], { y: 2026, m: 1, m3d: 9600 });
});

test('st53Schemes: columns found by their headers (the yearly workbooks have no spacer column)', () => {
  const s = st53Schemes([
    ['ST-53 2025 Alberta In Situ Oil Sands Summary'],
    ['December 2025'],
    ['Operator', 'Scheme Name', 'Area', 'Approval Number', 'Recovery Method', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Monthly Average'],
    ['Imperial Oil Resources Limited', 'Cold Lake', 'Cold Lake', '8558GGG', 'Commercial-CSS', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 6.5],
  ]);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0], {
    approval: '8558', name: 'Cold Lake', operator: 'Imperial Oil Resources Limited', area: 'Cold Lake', method: 'Commercial-CSS',
    monthly: Array.from({ length: 12 }, (_, i) => ({ y: 2025, m: i + 1, m3d: i + 1 })),
  });
});

test('approvalOf: the AER approval number GEM puts in front of an in-situ unit name', () => {
  assert.equal(approvalOf('10419Hh/Athabasca Oil and Gas Asset (Alberta, Canada)'), '10419');
  assert.equal(approvalOf('8558BBB/Cold Lake Oil Asset (Alberta, Canada)'), '8558');
  assert.equal(approvalOf('Christina Lake Oil Asset'), null);
  assert.equal(approvalOf(undefined), null);
});

const unit = (PipelineName, ProdOil = '') => ({ PipelineName, ProdOil });

test('aerFields: in-situ units get the reported scheme production, one unit per approval (the largest GEM estimate)', () => {
  const big = unit('10419Hh/Athabasca Oil and Gas Asset (Alberta, Canada)', 19.6);
  const small = unit('10419YY/Athabasca Oil Asset (Alberta, Canada)', 17.8);
  const other = unit('Some conventional field', 3);
  const aer = {
    mines: [],
    schemes: [{ approval: '10419', name: 'Sunrise', operator: 'Cenovus Energy Inc.', area: 'Athabasca', method: 'Commercial-SAGD', monthly: [{ y: 2026, m: 1, m3d: 1000 }, { y: 2026, m: 2, m3d: 2000 }] }],
  };
  const r = aerFields(aer, [small, big, other]);
  assert.equal(r.insitu.size, 1);
  const got = r.insitu.get(big);
  assert.equal(got.scheme.name, 'Sunrise');
  // m³/day × days in the month, in MSm³
  assert.deepEqual(got.monthly.map((x) => [x.y, x.m, x.oil, x.oe, x.gas]), [[2026, 1, 0.031, 0.031, 0], [2026, 2, 0.056, 0.056, 0]]);
  assert.equal(r.insitu.has(small), false);
  assert.deepEqual(r.unmatched, []);
});

test('aerFields: a scheme without a GEM unit is listed as unmatched with its last-12-month rate', () => {
  const aer = { mines: [], schemes: [{ approval: '11798', name: 'Narrows Lake', operator: 'Cenovus Energy Inc.', monthly: [{ y: 2026, m: 1, m3d: 10000 }] }] };
  const r = aerFields(aer, []);
  assert.deepEqual(r.unmatched.map((s) => [s.approval, s.name, Math.round(s.kbd)]), [['11798', 'Narrows Lake', 63]]);
});

test('aerFields: mines become fields with their owners; the GEM units they stand for are replaced', () => {
  const kearl = unit('10829L/Kearl Lake Oil and Gas Asset (Alberta, Canada)');
  const aer = {
    mines: [
      { facility: 'ABOS0101871', name: 'Kearl Mine Project 2-9-097-07W4M', operator: 'Imperial Oil Resources Limited', monthly: [{ y: 2026, m: 7, m3: 1500000 }] },
      { facility: 'ABOS9999999', name: 'NEW MINE', operator: 'Someone', monthly: [{ y: 2026, m: 7, m3: 1 }] },
    ],
    schemes: [],
  };
  const r = aerFields(aer, [kearl]);
  assert.equal(r.replaced.has(kearl), true);
  assert.equal(r.mines.length, 1);
  const m = r.mines[0];
  assert.equal(m.name, MINES.ABOS0101871.name);
  assert.deepEqual(m.coords, MINES.ABOS0101871.coords);
  assert.deepEqual(m.owners, MINES.ABOS0101871.owners);
  assert.equal(m.aerName, 'Kearl Mine Project 2-9-097-07W4M');
  assert.deepEqual(m.monthly, [{ y: 2026, m: 7, oil: 1.5, gas: 0, ngl: null, cond: null, oe: 1.5, water: null }]);
  assert.deepEqual(r.unknownMines.map((x) => x.facility), ['ABOS9999999']);
});

test('aerFields: last-12-month production counts the 12 months up to the newest month of the report', () => {
  const a = unit('1111A/Athabasca Oil Asset (Alberta, Canada)'), b = unit('2222B/Athabasca Oil Asset (Alberta, Canada)');
  const months = (y, from, to, m3d) => Array.from({ length: to - from + 1 }, (_, i) => ({ y, m: from + i, m3d }));
  const aer = {
    mines: [{ facility: 'ABOS0093231', name: 'CNRL HORIZON OIL SANDS PROJECT', operator: 'x', monthly: [{ y: 2025, m: 8, m3: 1e6 }, { y: 2025, m: 9, m3: 2e6 }, { y: 2026, m: 8, m3: 3e6 }] }],
    schemes: [
      { approval: '1111', name: 'A', operator: 'x', monthly: [...months(2025, 1, 12, 1000), ...months(2026, 1, 10, 1000)] },
      { approval: '2222', name: 'B', operator: 'x', monthly: months(2025, 1, 6, 1000) },
    ],
  };
  const r = aerFields(aer, [a, b]);
  // Nov 2025 – Oct 2026: 365 days at 1000 m³/day
  assert.equal(r.insitu.get(a).to, '2026-10');
  assert.equal(Math.round(r.insitu.get(a).last12 * 1e6), 365000);
  assert.equal(r.insitu.get(b).last12, 0);
  // the mines' report ends in Aug 2026: Aug 2025 falls out, Sep 2025 and Aug 2026 count
  assert.equal(r.mines[0].to, '2026-08');
  assert.equal(r.mines[0].last12, 5);
});

test('operatorName: AER operators without footnote marks and legal form, as GEM names operators', () => {
  assert.equal(operatorName('Cenovus Energy Inc. (¹)'), 'Cenovus Energy');
  assert.equal(operatorName('Canadian Natural Resources Limited'), 'Canadian Natural Resources');
  assert.equal(operatorName('Spur Petroleum Ltd. (¹²)'), 'Spur Petroleum');
  assert.equal(operatorName('Athabasca Oil Corporation'), 'Athabasca Oil');
  assert.equal(operatorName('CNOOC Petroleum North America ULC (¹)'), 'CNOOC Petroleum North America');
  assert.equal(operatorName('ConocoPhillips Canada Resources Corp.'), 'ConocoPhillips Canada Resources');
  assert.equal(operatorName(''), null);
});
