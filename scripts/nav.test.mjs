import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageKey, paramsFromState, stateFromParams, shouldPush } from '../src/lib/navCore.mjs';

const base = { tab: 'explore', lens: 'oilgas', where: 'world', browse: null, id: null, company: null, about: false, focus: null, country: null, year: null };
const list = { ...base, browse: { what: 'fields', where: 'world', sort: 'oe12' } };

test('a sort change is not a new page', () => {
  assert.equal(shouldPush(list, { ...list, browse: { ...list.browse, sort: 'start' } }), false);
  assert.equal(pageKey(list), pageKey({ ...list, where: 'c:NO', focus: 'NO' }));
});

test('list → feature is a new page', () => {
  assert.equal(shouldPush(list, { ...list, id: 'no-field-1' }), true);
  assert.equal(shouldPush(base, list), true);
  assert.equal(shouldPush(base, { ...base, tab: 'companies' }), true);
});

test('a map click from one feature to another replaces', () => {
  assert.equal(shouldPush({ ...base, id: 'a' }, { ...base, id: 'b' }, { fromMap: true }), false);
  assert.equal(shouldPush({ ...base, id: 'a' }, { ...base, id: 'b' }), true);
  assert.equal(shouldPush(base, { ...base, id: 'b' }, { fromMap: true }), true);
});

test('where round-trips without a list', () => {
  const p = paramsFromState({ ...base, where: 'c:NO' });
  assert.deepEqual(p, { where: 'c:NO' });
  assert.equal(stateFromParams(new URLSearchParams(p), base).where, 'c:NO');
  assert.deepEqual(paramsFromState(base), {});
});

test('old list links still parse', () => {
  const s = stateFromParams(new URLSearchParams('browse=fields&where=c:BR'), base);
  assert.equal(s.browse.what, 'fields');
  assert.equal(s.where, 'c:BR');
  assert.deepEqual(paramsFromState(s), { browse: 'fields', where: 'c:BR' });
});

test('tab=companies round-trips', () => {
  const p = paramsFromState({ ...base, tab: 'companies', company: 'equinor' });
  assert.equal(p.tab, 'companies');
  const s = stateFromParams(new URLSearchParams(p), base);
  assert.equal(s.tab, 'companies');
  assert.equal(s.company, 'equinor');
  assert.equal(stateFromParams(new URLSearchParams('company=equinor'), base).tab, 'companies');
});

test('lens, year, country and about round-trip as App writes them', () => {
  assert.deepEqual(paramsFromState({ ...base, lens: 'emissions' }), { lens: 'emissions' });
  assert.deepEqual(paramsFromState({ ...base, lens: 'history', year: 1990 }), { year: '1990' });
  assert.deepEqual(paramsFromState({ ...base, lens: 'energy', country: 'NOR' }), { country: 'NOR' });
  assert.deepEqual(paramsFromState({ ...base, lens: 'energy' }), { lens: 'energy' });
  assert.deepEqual(paramsFromState({ ...base, about: true }), { tab: 'data' });
  for (const p of [{ lens: 'emissions' }, { year: '1990' }, { country: 'NOR' }, { tab: 'data' }, { id: 'x', focus: 'NO', where: 'c:NO' }]) {
    assert.deepEqual(paramsFromState(stateFromParams(new URLSearchParams(p), base)), p);
  }
  // a list belongs to Oil & gas Explore: not written elsewhere
  assert.deepEqual(paramsFromState({ ...list, tab: 'companies' }), { tab: 'companies' });
});

test('the official statistics page is a page and round-trips', () => {
  const s = { ...base, where: 'c:NO', stats: 'no' };
  assert.equal(shouldPush({ ...base, where: 'c:NO' }, s), true);
  assert.deepEqual(paramsFromState(s), { where: 'c:NO', stats: 'no' });
  assert.equal(stateFromParams(new URLSearchParams('where=c:NO&stats=no'), base).stats, 'no');
  assert.equal(stateFromParams(new URLSearchParams('where=c:NO'), base).stats, null);
});

test('a country in Energy & trade is a page', () => {
  const energy = { ...base, lens: 'energy' };
  assert.equal(shouldPush(energy, { ...energy, country: 'NOR' }), true);
  assert.equal(shouldPush({ ...energy, country: 'NOR' }, { ...energy, country: 'NOR', year: null }), false);
});
