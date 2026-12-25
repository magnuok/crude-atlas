import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MINE_MAX, isSaved, toggleSaved, removeSaved, parseMine, groupMine, changeSince, fillSnaps, savedEntry } from '../src/lib/mineCore.ts';

const a = { kind: 'feature', id: 'a', name: 'A' };
const b = { kind: 'company', id: 'b', name: 'B' };

test('toggleSaved adds at the front with added=now, and removes when saved', () => {
  const one = toggleSaved([], a, 5);
  assert.deepEqual(one, [{ ...a, added: 5 }]);
  assert.equal(isSaved(one, 'feature', 'a'), true);
  assert.equal(isSaved(one, 'company', 'a'), false);
  const two = toggleSaved(one, b, 6);
  assert.deepEqual(two.map((x) => x.id), ['b', 'a']);
  assert.deepEqual(toggleSaved(two, a, 7).map((x) => x.id), ['b']);
  assert.deepEqual(removeSaved(two, 'company', 'b').map((x) => x.id), ['a']);
});

test('toggleSaved caps at MINE_MAX', () => {
  let list = [];
  for (let i = 0; i < MINE_MAX; i++) list = toggleSaved(list, { kind: 'place', id: String(i), name: String(i) }, i);
  const next = toggleSaved(list, { kind: 'place', id: 'new', name: 'new' }, 999);
  assert.equal(next.length, MINE_MAX);
  assert.equal(next[0].id, 'new');
  assert.equal(next.some((x) => x.id === '0'), false);
});

test('parseMine is tolerant', () => {
  assert.deepEqual(parseMine(null), []);
  assert.deepEqual(parseMine('x'), []);
  assert.deepEqual(parseMine('{}'), []);
  const raw = JSON.stringify([
    { kind: 'feature', id: 'a', name: 'A', added: 1, bbox: [1, 2, 3, 4] },
    { kind: 'feature', id: 'a', name: 'A again', added: 2 },
    { kind: 'bogus', id: 'x', name: 'X', added: 1 },
    { kind: 'company', name: 'no id' },
    { kind: 'company', id: 'c' },
    null,
    'str',
    { kind: 'place', id: 'p', name: 'P', bbox: [1, 'x', 3, 4] },
  ]);
  const out = parseMine(raw);
  assert.deepEqual(out.map((x) => `${x.kind}:${x.id}`), ['feature:a', 'place:p']);
  assert.equal(out[0].name, 'A');
  assert.deepEqual(out[0].bbox, [1, 2, 3, 4]);
  assert.equal('bbox' in out[1], false);
  const many = JSON.stringify(Array.from({ length: 10000 }, (_, i) => ({ kind: 'place', id: String(i), name: 'p', added: i })));
  assert.equal(parseMine(many).length, MINE_MAX);
});

test('a saved company that is part of another one now becomes that one, once and without its old figure', () => {
  const raw = JSON.stringify([
    { kind: 'company', id: 'coterra-energy', name: 'Coterra Energy', added: 3, snap: 25, sub: '9 fields' },
    { kind: 'company', id: 'devon', name: 'Devon Energy', added: 2, snap: 28 },
    { kind: 'company', id: 'suncor', name: 'Suncor', added: 1, snap: 4 },
    { kind: 'company', id: 'equinor', name: 'Equinor', added: 0, snap: 110 },
  ]);
  assert.deepEqual(parseMine(raw), [
    { kind: 'company', id: 'devon', name: 'Devon Energy', added: 3 },
    { kind: 'company', id: 'suncor-energy', name: 'Suncor Energy', added: 1 },
    { kind: 'company', id: 'equinor', name: 'Equinor', added: 0, snap: 110 },
  ]);
});

test('groupMine orders kinds and leaves out empty groups', () => {
  const list = [{ ...a, kind: 'place', added: 1 }, { ...a, added: 2 }, { ...b, added: 3 }];
  assert.deepEqual(groupMine(list).map((g) => g.kind), ['feature', 'company', 'place']);
  assert.equal(groupMine([]).length, 0);
});

test('changeSince', () => {
  assert.ok(Math.abs(changeSince(100, 104) - 0.04) < 1e-9);
  assert.equal(changeSince(0, 5), null);
  assert.equal(changeSince(undefined, 5), null);
  assert.equal(changeSince(5, undefined), null);
  assert.equal(changeSince(NaN, 5), null);
});

test('fillSnaps gives fields saved before the numbers were in their figure', () => {
  const list = [
    { kind: 'feature', id: 'f1', name: 'F1', fk: 'field', added: 1 },
    { kind: 'feature', id: 'f2', name: 'F2', fk: 'field', added: 1, snap: 3 },
    { kind: 'feature', id: 'f3', name: 'F3', fk: 'field', added: 1 },
    { kind: 'company', id: 'f1', name: 'C', added: 1 },
  ];
  const values = new Map([['f1', 10], ['f2', 99], ['f3', 7]]);
  const out = fillSnaps(list, new Set(['f1', 'f2']), (id) => values.get(id));
  assert.equal(out[0].snap, 10);
  assert.equal(out[1].snap, 3, 'a snapshot that is there stays');
  assert.equal(out[2].snap, undefined, 'only the ones waiting for it');
  assert.equal(out[3].snap, undefined, 'only features');
  assert.equal(fillSnaps(list, new Set(['f3']), () => undefined), list, 'nothing known: the same list');
  assert.equal(fillSnaps(list, new Set(), (id) => values.get(id)), list);
});

test('savedEntry turns a saved feature into what search picks, with or without a box', () => {
  const item = { kind: 'feature', id: 'no-field-1', name: 'Troll', fk: 'field', region: 'no', country: 'NO', added: 1 };
  assert.deepEqual(savedEntry(item), { id: 'no-field-1', name: 'Troll', kind: 'field', region: 'no', country: 'NO', sub: '', weight: 0, key: '' });
  assert.deepEqual(savedEntry({ ...item, bbox: [1, 2, 3, 4] }).bbox, [1, 2, 3, 4]);
  assert.equal(savedEntry({ kind: 'feature', id: 'x', name: 'X', added: 1 }).kind, 'field');
});
