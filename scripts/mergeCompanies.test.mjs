import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCompanies } from '../src/app/mergeCompanies.ts';
import { buildCompanies } from './lib.mjs';
import { isOperator } from '../shared/companyGroups.ts';

const company = (name, over = {}) => ({ id: name, name, short: name, equity12: 0, operated12: 0, remainingNet: 0, operatedFields: 0, fields: [], yearly: [], ...over });
const file = (companies, over = {}) => ({ cutoff: '2025-12', note: 'n', companies, ...over });

test('the companies of a group become one, over the regions, with their volumes added', () => {
  const { companies } = mergeCompanies([
    file([company('Equinor Energy AS', { equity12: 5, yearly: [{ y: 2024, oe: 5 }] })]),
    file([company('Equinor UK Limited', { equity12: 2, yearly: [{ y: 2024, oe: 2 }, { y: 2023, oe: 1 }] }), company('Shell Something', { equity12: 9 })]),
  ]);
  const equinor = companies.find((c) => c.name === 'Equinor');
  assert.equal(equinor.equity12, 7);
  assert.deepEqual(equinor.members, ['Equinor Energy AS', 'Equinor UK Limited']);
  assert.deepEqual(equinor.yearly, [{ y: 2023, oe: 1 }, { y: 2024, oe: 7 }]);
  assert.ok(companies[0].equity12 >= companies[1].equity12, 'largest first');
});

test('a field held by two members of a group counts once, with their shares added', () => {
  const f = (share, operator) => ({ id: 'no-field-1', name: 'F', share, operator, oe12: 1 });
  const { companies } = mergeCompanies([file([company('Equinor Energy AS', { fields: [f(40, false)] }), company('Equinor ASA', { fields: [f(20, true)] })])]);
  assert.equal(companies.length, 1);
  assert.equal(companies[0].fields.length, 1);
  assert.equal(companies[0].fields[0].share, 60);
  assert.equal(companies[0].operatedFields, 1);
});

test('a share that is not known stays so; one known part counts', () => {
  const company = (name, share) => ({ name, equity12: 0, operated12: 0, remainingNet: 0, yearly: [], fields: [{ id: 'f', name: 'F', share, operator: false, oe12: 1, hc: 'OIL' }] });
  const share = (...parts) => mergeCompanies([{ cutoff: '2025', note: '', companies: parts.map((s, i) => company(i ? 'Equinor UK Limited' : 'Equinor ASA', s)) }]).companies[0].fields[0].share;
  assert.equal(share(null, null), null);
  assert.equal(share(null, 30), 30);
  assert.equal(share(20, 30), 50);
});

test('a field its owner’s unit operates counts as operated by the owner', () => {
  const field = { id: 'f', name: 'F', hc: 'OIL', oe12: 4, operator: 'RN-Yuganskneftegaz', licensees: [{ company: 'Rosneft PJSC', share: 100 }], monthly: [] };
  const { companies } = mergeCompanies([buildCompanies([field], { cutoff: '2025', note: '' })]);
  assert.deepEqual(companies.map((c) => [c.name, c.equity12, c.operated12, c.operatedFields]), [['Rosneft', 4, 4, 1]]);
  // the licensees' list: the one named as operator, else the one it belongs to
  assert.deepEqual(['Rosneft PJSC', 'LUKOIL PJSC'].map((c) => isOperator(c, field.operator, ['Rosneft PJSC', 'LUKOIL PJSC'])), [true, false]);
  assert.deepEqual(['Equinor Energy AS', 'Equinor ASA'].map((c) => isOperator(c, 'Equinor Energy AS', ['Equinor Energy AS', 'Equinor ASA'])), [true, false]);
  assert.equal(isOperator('X', null, ['X']), false);
});
