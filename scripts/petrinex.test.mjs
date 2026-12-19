import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dlsPoint, newestMonth, operatorKey, parseVolumes, petrinexFields, schemeName } from './petrinex.mjs';

test('dlsPoint: legal location → lon/lat', () => {
  // 10-12-065-04W4 (Imperial's Maskwa battery near Cold Lake): about 54.61 N, 110.47 W
  const [lon, lat] = dlsPoint({ lsd: 10, sec: 12, twp: 65, rge: 4, mer: 4 });
  assert.ok(Math.abs(lat - 54.61) < 0.03, lat);
  assert.ok(Math.abs(lon + 110.47) < 0.05, lon);
  // section 1 is the township's south-east corner, section 6 its south-west, 7 sits above 6
  const p1 = dlsPoint({ sec: 1, twp: 1, rge: 1, mer: 5 }), p6 = dlsPoint({ sec: 6, twp: 1, rge: 1, mer: 5 }), p7 = dlsPoint({ sec: 7, twp: 1, rge: 1, mer: 5 });
  assert.ok(p1[0] > p6[0] && Math.abs(p6[0] - p7[0]) < 1e-4 && p7[1] > p6[1]);
  assert.equal(dlsPoint({ sec: 0, twp: 1, rge: 1, mer: 4 }), null);
});

test('parseVolumes: production at batteries only', () => {
  const head = 'ProductionMonth,OperatorBAID,OperatorName,ReportingFacilityID,ReportingFacilityProvinceState,ReportingFacilityType,ReportingFacilityIdentifier,ReportingFacilityName,ReportingFacilitySubType,ReportingFacilitySubTypeDesc,ReportingFacilityLocation,FacilityLegalSubdivision,FacilitySection,FacilityTownship,FacilityRange,FacilityMeridian,SubmissionDate,ActivityID,ProductID,FromToID,FromToIDProvinceState,FromToIDType,FromToIDIdentifier,Volume,Energy,Hours,CCICode,ProrationProduct,ProrationFactor,Heat';
  const row = (id, type, activity, product, volume, name = 'X BTY') => `2026-09,0001,"ACME, INC.",${id},AB,${type},1,${name},322,CRUDE OIL MULTIWELL PRORATION BATTERY,10-12-065-04W4,10,12,65,4,4,2026-10-21,${activity},${product},,,,,${volume},,,,,,`;
  const csv = [head, row('ABBT1', 'BT', 'PROD', 'OIL', '100'), row('ABBT1', 'BT', 'PROD', 'GAS', '50.5'), row('ABBT1', 'BT', 'DISP', 'OIL', '99'), row('ABGP1', 'GP', 'PROD', 'GAS', '1000'), row('ABBT1', 'BT', 'PROD', 'OIL', '20')].join('\r\n');
  const b = parseVolumes(csv);
  assert.equal(b.length, 1);
  assert.deepEqual({ ...b[0], point: null }, { id: 'ABBT1', name: 'X BTY', operator: 'ACME, INC.', kind: 'CRUDE OIL MULTIWELL PRORATION BATTERY', point: null, oil: 120, cond: 0, gas: 50.5, water: 0 });
});

test('newestMonth: two months back', () => {
  assert.deepEqual(newestMonth(new Date('2026-12-19')), { y: 2026, m: 10 });
  assert.deepEqual(newestMonth(new Date('2027-01-05')), { y: 2026, m: 11 });
});

test('names', () => {
  assert.equal(operatorKey('Cenovus Energy Inc. (¹)'), operatorKey('CENOVUS ENERGY INC.'));
  assert.equal(schemeName('CVE CHRISTINA LAKE LEISMER 08-17'), 'Christina Lake Leismer');
  assert.equal(schemeName('Kirby North 01-06-075-08W4'), 'Kirby North');
});

test('petrinexFields: batteries into outlines, oil sands schemes without a GEM unit', () => {
  const square = (x, y, d) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
  const big = { name: 'Big', geometry: square(-115, 53, 1) };
  const small = { name: 'Small', geometry: square(-114.6, 53.4, 0.2) };
  const empty = { name: 'Empty', geometry: square(-100, 50, 0.1) };
  const point = { name: 'Pool', geometry: { type: 'Point', coordinates: [-105, 50] } };
  const bat = (id, point, oil, gas = 0, extra = {}) => ({ id, name: id, operator: 'ACME', kind: 'CRUDE OIL SINGLE-WELL BATTERY', point, oil, cond: 0, gas, water: 0, ...extra });
  const month = (m, mult = 1) => ({
    prov: 'AB', y: 2026, m,
    batteries: [
      bat('in-small', [-114.5, 53.5], 1000 * mult, 2000),
      bat('in-big', [-114.2, 53.2], 3000 * mult),
      bat('near-pool', [-105.05, 50], 500),
      bat('far', [-90, 60], 700),
      bat('sands-other', [-111, 56], 2000, 0, { operator: 'TINY OIL LTD.', kind: 'CRUDE BITUMEN SINGLE-WELL BATTERY', name: 'TINY HANGINGSTONE 01-02' }),
      bat('sands-matched', [-110.6, 54.6], 9000, 0, { operator: 'BIG SANDS LTD.', kind: 'IN-SITU OIL SANDS' }),
    ],
  });
  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => month(m));
  const aer = {
    matched: [{ name: 'Big Project', operator: 'Big Sands Ltd.' }],
    unmatched: [
      { name: 'Little Project', operator: 'Big Sands Ltd.', approval: '123', area: 'Cold Lake', kbd: 1, monthly: [{ y: 2026, m: 12, m3d: 100 }] },
      { name: '', operator: 'Tiny Oil Ltd.', approval: '456', area: 'Athabasca', kbd: 1, monthly: [] },
    ],
  };
  const plan = petrinexFields({ months, to: '2026-12' }, [big, small, empty, point], aer);
  const r = (u) => plan.reported.get(u);
  // the battery inside both outlines goes to the smaller one
  assert.equal(r(small).oil12, 0.012);
  assert.equal(r(small).gas12, 0.024);
  assert.equal(r(big).oil12, 0.036);
  assert.equal(r(point).oil12, 0.006);
  assert.equal(r(empty).last12, 0);
  assert.equal(r(empty).batteries, 0);
  assert.equal(r(small).monthly.length, 12);
  assert.deepEqual(r(small).operators, [{ company: 'ACME', share: 1 }]);
  assert.equal(plan.outside.batteries, 1);
  assert.equal(plan.outside.oil, 0.0084);
  // Tiny Oil has no AER-reported unit: its battery is a scheme of its own; Big Sands' other scheme gets the AER's volume
  const tiny = plan.schemes.find((s) => s.source === 'petrinex');
  assert.equal(tiny.oil12, 0.024);
  assert.deepEqual(tiny.approvals, ['456']);
  const little = plan.schemes.find((s) => s.source === 'aer');
  assert.equal(little.name, 'Little Project');
  assert.deepEqual(little.point, [-110.6, 54.6]);
  assert.equal(little.oil12, 0.0031);
  assert.equal(plan.schemes.length, 2);
});
