import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateLeases, fieldKey, gemAsset, lastCompleteMonth, monthlyOf, operatorKey, operatorName, rrcFields, shareListing } from './rrc.mjs';

const HEAD = 'OIL_GAS_CODE}DISTRICT_NO}LEASE_NO}CYCLE_YEAR}CYCLE_MONTH}CYCLE_YEAR_MONTH}LEASE_NO_DISTRICT_NO}OPERATOR_NO}FIELD_NO}FIELD_TYPE}GAS_WELL_NO}PROD_REPORT_FILED_FLAG}LEASE_OIL_PROD_VOL}LEASE_OIL_ALLOW}LEASE_OIL_ENDING_BAL}LEASE_GAS_PROD_VOL}LEASE_GAS_ALLOW}LEASE_GAS_LIFT_INJ_VOL}LEASE_COND_PROD_VOL}LEASE_COND_LIMIT}LEASE_COND_ENDING_BAL}LEASE_CSGD_PROD_VOL}LEASE_CSGD_LIMIT}LEASE_CSGD_GAS_LIFT}LEASE_OIL_TOT_DISP}LEASE_GAS_TOT_DISP}LEASE_COND_TOT_DISP}LEASE_CSGD_TOT_DISP}DISTRICT_NAME}LEASE_NAME}OPERATOR_NAME}FIELD_NAME';
/** A lease row: oil, gas, condensate and casinghead gas in the dump's columns. */
const row = (y, m, op, field, [oil, gas, cond, csgd], opName = 'JAVELIN ENERGY PARTNERS MANAGEMENT, LLC', fieldName = 'BRISCOE RANCH (EAGLEFORD)') =>
  ['O', '01', '1', y, String(m).padStart(2, '0'), '', '', op, field, 'ON', '', 'Y', oil, 0, 0, gas, 0, 0, cond, 0, 0, csgd, 0, 0, 0, 0, 0, 0, '01', 'LEASE', opName, fieldName].join('}');

test('aggregateLeases: summed per field, operator and month from the first year, empty rows left out', async () => {
  const lines = [
    HEAD,
    row(2014, 12, '1', '10', [100, 0, 0, 0]), // before `from`
    row(2015, 1, '1', '10', [100, 10, 0, 50]),
    row(2015, 1, '1', '10', [20, 0, 5, 0]), // a second lease of the same pair
    row(2015, 2, '2', '10', [0, 0, 0, 0], 'EOG RESOURCES, INC.'), // nothing produced
    row(2015, 2, '2', '10', [7, 0, 0, 0], 'EOG RESOURCES, INC.'),
  ];
  const agg = await aggregateLeases(lines, { from: 2015 });
  assert.equal(agg.from, 2015);
  assert.deepEqual(agg.pairs, { '10|1': [[0, 120, 10, 5, 50]], '10|2': [[1, 7, 0, 0, 0]] });
  assert.deepEqual(agg.operators, { 1: 'JAVELIN ENERGY PARTNERS MANAGEMENT, LLC', 2: 'EOG RESOURCES, INC.' });
  assert.deepEqual(agg.fields, { 10: 'BRISCOE RANCH (EAGLEFORD)' });
  await assert.rejects(aggregateLeases(['A}B']), /no CYCLE_YEAR column/);
});

test('names: RRC and GEM spellings of fields and operators meet', () => {
  assert.equal(fieldKey('NEWARK, EAST (BARNETT SHALE)'), fieldKey('Newark East (Barnett Shale)'));
  assert.equal(fieldKey('SUGARKANE (EAGLE FORD)'), fieldKey('Sugarkane (Eagleford)'));
  assert.equal(fieldKey('GARDEN CITY, S. (WOLFCAMP)'), fieldKey('Garden City South (Wolfcamp)'));
  assert.notEqual(fieldKey('EAGLEVILLE (EAGLE FORD-1)'), fieldKey('Eagleville (Eagle Ford-2)'));
  assert.equal(operatorKey('JAVELIN ENERGY PARTNERS MANAGEMENT, LLC'), operatorKey('Javelin Energy Partners Mgmt'));
  assert.equal(operatorKey('MURPHY EXPL. & PROD. CO. - USA'), operatorKey('Murphy Expl. & Prod. Co. - Usa'));
  assert.equal(operatorName('EOG RESOURCES, INC.'), 'EOG Resources');
  assert.equal(operatorName('PIONEER NATURAL RES. USA, INC.'), 'Pioneer Natural Res. USA');
  assert.deepEqual(gemAsset('Briscoe Ranch (Eagleford) - Murphy Expl. & Prod. Co. - Usa Oil and Gas Asset (Texas, United States)'), { field: 'Briscoe Ranch (Eagleford)', operator: 'Murphy Expl. & Prod. Co. - Usa' });
  assert.deepEqual(gemAsset('Means - Xto Energy Oil Asset (Texas, United States)'), { field: 'Means', operator: 'Xto Energy' });
  assert.equal(gemAsset('Spraberry Trend Oil and Gas Project (Texas, United States)'), null);
});

test('shareListing: the zip, its date and the form state of the GoAnywhere share page', () => {
  const html = `<input type="hidden" name="javax.faces.ViewState" id="j_id__v_0:javax.faces.ViewState:1" value="MDlBNzdE" autocomplete="off" />
    <td role="gridcell" class="NameColumn"><a id="fileTable:0:j_id_2f" href="#" class="ui-commandlink ui-widget" onclick="x">PDQ_DSV.zip</a></td><td role="gridcell" class="ModifiedOnColumn">11/27/26 6:01:24 AM</td>`;
  assert.deepEqual(shareListing(html), { link: 'fileTable:0:j_id_2f', name: 'PDQ_DSV.zip', date: '2026-11-27', viewState: 'MDlBNzdE' });
  assert.equal(shareListing('<html></html>'), null);
});

test('monthlyOf and lastCompleteMonth: units and the late-reported tail', () => {
  // 6289.8 bbl = 1000 Sm³; 1000 mcf = 28 316.8 Sm³
  const [x] = monthlyOf([[[13, 6289.8, 1000, 6289.8, 1000]]], 2015, 99);
  assert.deepEqual(x, { y: 2016, m: 2, oil: 0.001, gas: 0.000057, ngl: 0, cond: 0.001, oe: 0.002057, water: null });
  assert.deepEqual(monthlyOf([[[13, 1, 0, 0, 0], [14, 1, 0, 0, 0]]], 2015, 13).length, 1); // after `end`: left out
  const full = (i) => [i, 1000, 0, 0, 0];
  const agg = { pairs: { a: [full(0), full(1), full(2), full(3), full(4), full(5), full(6), full(7), [8, 950, 0, 0, 0], [9, 500, 0, 0, 0]] } };
  assert.equal(lastCompleteMonth(agg), 8); // 950 ≥ 90 % of 1000, 500 is not
});

test('rrcFields: operator units get their pairs, "all" plays the whole field, "rest" plays what is left', () => {
  const months = (v) => Array.from({ length: 12 }, (_, i) => [i, v, 0, 0, 0]);
  const agg = {
    from: 2025,
    fields: { 1: 'SPRABERRY (TREND AREA)', 2: 'BRISCOE RANCH (EAGLEFORD)', 3: 'SUGARKANE (EAGLE FORD)', 4: 'SOMEWHERE (ELSE)' },
    operators: { 10: 'PIONEER NATURAL RES. USA, INC.', 11: 'JAVELIN ENERGY PARTNERS MANAGEMENT, LLC', 12: 'JAVELIN ENERGY, LLC', 13: 'SMALL OPERATOR LLC' },
    pairs: { '1|10': months(6289.8), '1|13': months(6289.8), '2|11': months(6289.8), '2|12': months(6289.8), '3|13': months(6289.8), '4|13': months(6289.8) },
  };
  const unit = (name, operator) => ({ PipelineName: `${name} (Texas, United States)`, Operator: operator });
  const pioneer = unit('Spraberry (Trend Area) - Pioneer Natural Res. Usa Oil and Gas Asset', 'Pioneer Natural Resources');
  const javelin = unit('Briscoe Ranch (Eagleford) - Javelin Energy Partners Mgmt Oil and Gas Asset', 'Javelin Energy Partners Management');
  const javelin2 = unit('Briscoe Ranch (Eagleford) - Javelin Energy Oil and Gas Asset', 'Javelin Energy');
  const spraberry = unit('Spraberry Trend Oil and Gas Project', '');
  const eagleford = unit('Eagleford Oil and Gas Project', '');
  const nowhere = unit('Nowhere (Shale) - Pioneer Oil and Gas Asset', 'Pioneer');
  const plan = rrcFields(agg, [pioneer, javelin, javelin2, spraberry, eagleford, nowhere]);
  const per12 = 12 * 0.001; // MSm³ over 12 months for one pair
  assert.equal(plan.to, '2025-12');
  assert.equal(plan.reported.get(pioneer).oil12, per12);
  assert.equal(plan.reported.get(pioneer).operator, 'PIONEER NATURAL RES. USA, INC.');
  // "JAVELIN" (key of both RRC names) – each pair to the unit whose name matches exactly
  assert.equal(plan.reported.get(javelin).oil12, 2 * per12);
  assert.equal(plan.reported.get(javelin2).oil12, 0);
  assert.equal(plan.reported.get(spraberry).oil12, 2 * per12); // both operators of the whole field
  assert.equal(plan.reported.get(spraberry).mode, 'all');
  assert.equal(plan.reported.get(eagleford).oil12, per12); // Sugarkane only: Briscoe Ranch's pairs belong to Javelin
  assert.deepEqual(plan.unmatched.map((u) => [u.unit, u.why]), [[nowhere, 'no RRC field']]);
  assert.deepEqual(plan.left, { oil12: per12, gas12: 0 }); // SOMEWHERE (ELSE)
});
