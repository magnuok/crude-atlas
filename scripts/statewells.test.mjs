import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastCompleteMonth, mi, stateAsset, wellFields } from './statewells.mjs';
import { CO2_POOL, nmFieldKey, nmPoint, parseCounty, sectionOffset, townshipCentre, townshipKey } from './gotech.mjs';
import { listWorkbooks, parseOilSheet } from './ndic.mjs';

test('stateAsset reads GEM operator units of any state', () => {
  assert.deepEqual(stateAsset('Alexander - Grayson Mill Operating, Llc Oil and Gas Asset (North Dakota, United States)'), { field: 'Alexander', operator: 'Grayson Mill Operating, Llc', state: 'North Dakota' });
  assert.deepEqual(stateAsset('Bone Spring, North - Mewbourne Oil Oil and Gas Asset (New Mexico, United States)'), { field: 'Bone Spring, North', operator: 'Mewbourne Oil', state: 'New Mexico' });
  assert.equal(stateAsset('Wolfcamp Oil and Gas Project (United States)'), null);
});

test('lastCompleteMonth skips a short newest month', () => {
  const t = new Map([[1, 100], [2, 100], [3, 100], [4, 100], [5, 100], [6, 100], [7, 100], [8, 40]]);
  assert.equal(lastCompleteMonth(t), 7);
  t.set(8, 95);
  assert.equal(lastCompleteMonth(t), 8);
});

const well = (field, operator, oil, point = [-103, 48], group = field) => ({ field, group, operator, point, prod: Array.from({ length: 12 }, (_, k) => [mi(2026, 1) + k, oil, oil * 2]) });

test('wellFields: pairs to units, idle units, groups and the rest', () => {
  const units = [
    { PipelineName: 'Alexander - Grayson Mill Operating, Llc Oil and Gas Asset (North Dakota, United States)', Operator: 'Grayson Mill Operating' },
    { PipelineName: 'Alexander - Continental Resources, Inc. Oil and Gas Asset (North Dakota, United States)', Operator: 'Continental Resources' },
    { PipelineName: 'Nowhere - Somebody Oil and Gas Asset (North Dakota, United States)', Operator: 'Somebody' },
  ];
  const wells = [
    well('ALEXANDER', 'CONTINENTAL RESOURCES, INC.', 3000),
    well('ALEXANDER', 'DEVON ENERGY WILLISTON, L.L.C', 2000, [-103.2, 48]),
    well('ALEXANDER', 'DEVON ENERGY WILLISTON, L.L.C', 2000, [-103.0, 48]),
    well('SORKNESS', 'KRAKEN OPERATING, LLC', 9000, [-102, 48.5]),
    well('TINY', 'SMALL OIL CO', 30),
  ];
  const key = (s) => s.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const plan = wellFields(wells, units, { fieldKey: key, minBoed: 100 });
  assert.equal(plan.to, '2026-12');
  const cont = plan.reported.get(units[1]);
  assert.equal(cont.wells, 1);
  assert.ok(Math.abs(cont.oil12 - (3000 * 12) / 6.2898 / 1e6) < 1e-6);
  assert.equal(plan.reported.get(units[0]).idle, true); // Grayson Mill's wells are Devon's now
  assert.equal(plan.reported.get(units[0]).oil12, 0);
  assert.deepEqual(plan.unmatched, [units[2]]); // a field the state does not report keeps GEM's estimate
  assert.deepEqual(plan.groups.map((g) => [g.group, g.hasUnits]), [['SORKNESS', false], ['ALEXANDER', true]]);
  const alex = plan.groups.find((g) => g.group === 'ALEXANDER');
  assert.deepEqual(alex.point, [-103.1, 48]);
  assert.equal(alex.operators[0].company, 'DEVON ENERGY WILLISTON, L.L.C');
  assert.equal(plan.left.groups, 1); // TINY: 30 bbl/month is under 100 boe/d
});

test('wellFields prefers the operator in the unit name over GEM\'s current operator', () => {
  const units = [
    { PipelineName: 'Bone Spring - Cimarex Energy Of Colorado Oil and Gas Asset (New Mexico, United States)', Operator: 'Coterra Energy Operating' },
    { PipelineName: 'Bone Spring - Coterra Energy Operating Oil and Gas Asset (New Mexico, United States)', Operator: 'Coterra Energy Operating' },
  ];
  const plan = wellFields([well('RED HILLS;BONE SPRING', 'Coterra Energy Operating Co.', 5000)], units, { fieldKey: nmFieldKey });
  assert.equal(plan.reported.get(units[1]).wells, 1);
  assert.equal(plan.reported.get(units[0]).idle, true);
});

test('New Mexico pools and GEM fields share a key', () => {
  assert.equal(nmFieldKey('WILDCAT S243006B;LWR BONE SPRING'), nmFieldKey('Lower Bone Spring'));
  assert.equal(nmFieldKey('HACKBERRY;BONE SPRING, NE (O)'), 'BONE SPRING NORTHEAST OIL');
  assert.equal(nmFieldKey('Bone Spring (O)'), 'BONE SPRING OIL');
  assert.equal(nmFieldKey('PURPLE SAGE;WOLFCAMP (GAS)'), nmFieldKey('Wolfcamp (Gas)'));
  assert.equal(nmFieldKey('BASIN FRUITLAND COAL (GAS)'), nmFieldKey('Basin Fruitland Coal (Gas)'));
  assert.ok(CO2_POOL.test('BRAVO DOME CARBON DIOXIDE GAS 640') && CO2_POOL.test('BRAVO DOME CARBN DIOXIDE GAS AREA W') && CO2_POOL.test('WEST BRAVO DOME CO2 GAS'));
  assert.ok(!CO2_POOL.test('PURPLE SAGE;WOLFCAMP (GAS)'));
});

test('New Mexico township, section and unit letter → position', () => {
  assert.equal(townshipKey('23S  ', '32E'), '23S 32E');
  assert.equal(townshipKey('07S', '033E'), '7S 33E');
  assert.equal(townshipKey('', '32E'), null);
  assert.deepEqual(sectionOffset(1), [2.5, 2.5]); // north-east corner
  assert.deepEqual(sectionOffset(6), [-2.5, 2.5]);
  assert.deepEqual(sectionOffset(7), [-2.5, 1.5]); // the second row runs west to east
  assert.deepEqual(sectionOffset(36), [2.5, -2.5]);
  assert.deepEqual(sectionOffset(1, 'A'), [2.875, 2.875]); // NE quarter of the NE quarter
  assert.deepEqual(sectionOffset(1, 'M'), [2.125, 2.125]);
  assert.deepEqual(sectionOffset(1, '3'), [2.5, 2.5]); // a lot number: the section's centre
  assert.equal(sectionOffset(0, 'A'), null);
  const table = { '23S 32E': [-103.65, 32.31] };
  const [lon, lat] = nmPoint('23S', '32E', '1', 'A', table);
  assert.ok(lon > -103.65 && lat > 32.31 && lat < 32.36);
  // a township missing from the table: moved from its neighbour, six miles a township
  const [lon2, lat2] = townshipCentre('24S 33E', table);
  assert.ok(Math.abs(lat2 - (32.31 - 6 / 69.05)) < 1e-9 && lon2 > -103.65 + 0.09 && lon2 < -103.65 + 0.11);
  assert.equal(townshipCentre('10N 20W', table), null);
});

test('parseCounty reads GO-TECH county files and leaves CO2 pools out', () => {
  const head = ['PropertyName', 'WellID', 'API', 'OgridName', 'Township', 'Range', 'Section', 'Unit', 'CountyName', 'Formation', 'LandType', 'PoolName',
    ...Array.from({ length: 12 }, (_, k) => `Oil${k + 1}`), ...Array.from({ length: 12 }, (_, k) => `Gas${k + 1}`), 'Year'];
  const row = (pool, oil) => ['"X #1"', '1', '3001549337', '"MEWBOURNE OIL CO"', '26S', '28E', '12', 'M', '"Eddy"', '"None"', '"F"', `"${pool}"`, oil, ...Array(11).fill(0), 500, ...Array(11).fill(0), 2026].join(',');
  const csv = [head.join(','), row('PURPLE SAGE;WOLFCAMP (GAS)', 100), row('BRAVO DOME CARBON DIOXIDE GAS 640', 0), row('EMPTY;POOL', 0).replace(',500,', ',0,')].join('\n');
  const wells = parseCounty(csv, { '26S 28E': [-104.07, 32.06] });
  assert.equal(wells.length, 1);
  assert.equal(wells[0].operator, 'MEWBOURNE OIL CO');
  assert.equal(wells[0].field, 'PURPLE SAGE;WOLFCAMP (GAS)');
  assert.deepEqual(wells[0].prod, [[mi(2026, 1), 100, 500]]);
  assert.ok(wells[0].point[0] > -104.04 && wells[0].point[0] < -104.03); // section 12 is on the east side
});

test('North Dakota: the index page and the Oil sheet', () => {
  const html = '{ index: "404", year: "2026", month: "01", fileName: "2026_01.pdf", fileSize: "1960", fileXtn: "pdf"}\n{ index: "405", year: "2026", month: "01", fileName: "2026_01.xlsx", fileSize: "3172", fileXtn: "xlsx"}\n{ index: "150", year: "2015", month: "05", fileName: "2015_05.xlsx", fileSize: "2054", fileXtn: "xlsx"}';
  assert.deepEqual(listWorkbooks(html), [{ y: 2015, m: 5, file: '2015_05.xlsx' }, { y: 2026, m: 1, file: '2026_01.xlsx' }]);
  const rows = [
    ['ReportDate', 'API_WELLNO', 'FileNo', 'Company', 'WellName', 'Quarter', 'Section', 'Township', 'Range', 'County', 'FieldName', 'Pool', 'Oil', 'Wtr', 'Days', 'Runs', 'Gas', 'GasSold', 'Flared', 'Lat', 'Long'],
    [45901, 33053039010000, 22023, 'DEVON ENERGY WILLISTON, L.L.C', 'BILL 14-23 1H', 'SWSW', 11, 151, 101, 'MCK', 'ALEXANDER', 'BAKKEN', 389, 1379, 30, 377, 1964, 1945, 4, 47.9075079085546, -103.580353736355],
    [45901, 33053039020000, 22024, 'SHUT IN CO', 'X 1', 'SWSW', 11, 151, 101, 'MCK', 'ALEXANDER', 'BAKKEN', 0, 0, 0, 0, 0, 0, 0, 47.9, -103.5],
    [45901, 33053039030000, 22025, 'NO PLACE CO', 'Y 1', 'SWSW', 11, 151, 101, 'MCK', 'ALEXANDER', 'BAKKEN', 10, 0, 3, 0, 5, 0, 0, 'NA', 'NA'],
  ];
  assert.deepEqual(parseOilSheet(rows), [
    ['33053039010000', 'ALEXANDER', 'DEVON ENERGY WILLISTON, L.L.C', -103.58035, 47.90751, 389, 1964],
    ['33053039030000', 'ALEXANDER', 'NO PLACE CO', null, null, 10, 5],
  ]);
});
