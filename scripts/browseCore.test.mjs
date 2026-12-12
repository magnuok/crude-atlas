import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inWhere, listRows, rowsOf, queryFromParams, queryToParams, SORTS, TOP_LISTS } from '../src/lib/browseCore.mjs';

const file = {
  cols: { fields: ['id', 'name', 'country', 'basin', 'hc', 'status', 'oe12', 'start', 'lon', 'lat'], facilities: ['id', 'name', 'country', 'basin', 'type', 'cap', 'start', 'active', 'lon', 'lat'] },
  fields: [
    ['a', 'Ghawar', 'SA', 'ghawar', 'OIL', 'Producing', 200, 1951, 49.3, 25.4],
    ['b', 'Troll', 'NO', 'northsea', 'GAS', 'Producing', 60, 1995, 3.7, 60.7],
    ['c', 'Johan Castberg', 'NO', 'barents', 'OIL', 'Producing', 10, 2025, 19, 72],
    ['d', 'Old', 'NO', 'northsea', 'OIL', 'Shut down', 0, null, 2, 57],
  ],
  facilities: [
    ['l1', 'Ras Laffan', 'QA', 'southpars', 'lng', 1400, 1999, 1, 51.6, 25.9],
    ['l2', 'Hammerfest LNG', 'NO', '', 'lng', 120, 2007, 1, 23.6, 70.7],
    ['r1', 'Mongstad', 'NO', 'northsea', 'refinery', 200, 1975, 1, 5, 60.8],
  ],
};
const fields = rowsOf(file, 'fields');
const facilities = rowsOf(file, 'facilities');

test('rows as objects', () => {
  assert.equal(fields[0].name, 'Ghawar');
  assert.equal(facilities[2].type, 'refinery');
});

test('where: country, basin, view', () => {
  assert.ok(inWhere(fields[1], 'c:NO'));
  assert.ok(!inWhere(fields[0], 'c:NO'));
  assert.ok(inWhere(fields[1], 'b:northsea'));
  assert.ok(inWhere(fields[2], 'view', [10, 65, 30, 75]));
  assert.ok(!inWhere(fields[0], 'view', [10, 65, 30, 75]));
  // a world-wide view (wider than 360°) keeps everything
  assert.ok(inWhere(fields[0], 'view', [-300, -85, 300, 85]));
  assert.ok(inWhere(fields[0], 'world'));
});

test('sort by production, newest (nulls last), name', () => {
  assert.deepEqual(listRows(fields, { what: 'fields', where: 'world', sort: 'oe12' }).map((r) => r.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(listRows(fields, { what: 'fields', where: 'world', sort: 'start' }).map((r) => r.id), ['c', 'b', 'a', 'd']);
  assert.deepEqual(listRows(fields, { what: 'fields', where: 'c:NO', sort: 'name' }).map((r) => r.id), ['c', 'd', 'b']);
});

test('filters: oil/gas, producing, type', () => {
  assert.deepEqual(listRows(fields, { what: 'fields', where: 'world', sort: 'oe12', filters: { hc: 'gas' } }).map((r) => r.id), ['b']);
  assert.deepEqual(listRows(fields, { what: 'fields', where: 'c:NO', sort: 'oe12', filters: { producing: true } }).map((r) => r.id), ['b', 'c']);
  assert.deepEqual(listRows(facilities, { what: 'facilities', type: 'lng', where: 'world', sort: 'cap' }).map((r) => r.id), ['l1', 'l2']);
});

test('query in the URL', () => {
  const q = { what: 'facilities', where: 'c:NO', sort: 'cap', type: 'lng' };
  const back = queryFromParams(new URLSearchParams(queryToParams(q)));
  assert.deepEqual({ what: back.what, where: back.where, sort: back.sort, type: back.type }, q);
  // unknown sort falls back to the kind's default
  assert.equal(queryFromParams(new URLSearchParams('browse=fields&sort=xyz')).sort, SORTS.fields[0].key);
  assert.equal(queryFromParams(new URLSearchParams('')), null);
  assert.ok(TOP_LISTS.length >= 5);
});
