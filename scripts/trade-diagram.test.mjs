import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandPath, diagramLayout } from '../src/lib/tradeDiagramCore.ts';
import { MAIN_FLOWS, shownArcs } from '../src/lib/tradeCore.ts';

const end = (id) => ({ id, name: id, lon: 0, lat: 0, region: 'eu' });
const arc = (from, to, mtoe, group = 'oil') => ({ id: `${from}|${to}|${group}`, from: end(from), to: end(to), group, value: mtoe, unit: 'Mt', mtoe, year: 2024, parts: [] });
const bySize = (arcs) => arcs.sort((a, b) => b.mtoe - a.mtoe);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const some = bySize([arc('A', 'X', 100), arc('A', 'Y', 40), arc('B', 'X', 30), arc('A', 'X', 20, 'gas'), arc('B', 'Z', 10)]);
/** 13 ends a side, 12 of them tiny */
const tiny = bySize([arc('big', 'BIG', 1000), ...Array.from({ length: 12 }, (_, i) => arc(`s${i}`, `b${i}`, 0.1 + i / 100))]);

test('the bands of an end fill its height, in one scale for both sides', () => {
  const { sellers, buyers, bands } = diagramLayout(some, { height: 300, join: 0 });
  const k = bands[0].h / bands[0].arc.mtoe;
  for (const b of bands) near(b.h, b.arc.mtoe * k);
  for (const [ends, side, y] of [[sellers, 'from', 'y0'], [buyers, 'to', 'y1']]) for (const e of ends) {
    const own = bands.filter((b) => b.arc[side].id === e.key).sort((p, q) => p[y] - q[y]);
    near(e.h, e.mtoe * k);
    near(own.reduce((s, b) => s + b.h, 0), e.h);
    let at = e.y;
    for (const b of own) { near(b[y], at); at += b.h; }
  }
});

test('the largest on top; oil and gas of a pair next to each other', () => {
  const { sellers, buyers, bands } = diagramLayout(some, { height: 300, join: 0 });
  assert.deepEqual(sellers.map((e) => e.key), ['A', 'B']);
  assert.deepEqual(buyers.map((e) => e.key), ['X', 'Y', 'Z']);
  assert.equal(sellers[0].mtoe, 160);
  const oil = bands.find((b) => b.arc.id === 'A|X|oil'), gas = bands.find((b) => b.arc.id === 'A|X|gas');
  near(gas.y0, oil.y0 + oil.h);
  near(gas.y1, oil.y1 + oil.h);
});

test('many tiny ends: names stay apart and nothing leaves the box', () => {
  const { sellers, buyers, bands, height } = diagramLayout(tiny, { height: 460, join: 0 });
  assert.equal(height, 460);
  for (const ends of [sellers, buyers]) {
    assert.equal(ends.length, 13);
    ends.slice(1).forEach((e, i) => assert.ok(e.labelY - ends[i].labelY >= 16));
    assert.ok(ends.every((e) => e.y >= 0 && e.y + e.h <= height + 1e-6 && e.labelY <= height - 8 + 1e-6));
  }
  assert.ok(bands.every((b) => b.h > 0 && b.y0 + b.h <= height + 1e-6 && b.y1 + b.h <= height + 1e-6));
});

test('a box too low for its names grows', () => {
  const { sellers, height } = diagramLayout(tiny, { height: 100, join: 0 });
  assert.ok(height > 100);
  assert.ok(sellers.every((e) => e.h > 0 && e.y + e.h <= height + 1e-6));
});

test('small ends are joined, last in the row; one alone keeps its name', () => {
  const { sellers, buyers, bands } = diagramLayout(tiny, { height: 460, join: 0.015 });
  assert.deepEqual(sellers.map((e) => e.name), ['big', '12 others']);
  assert.equal(sellers[1].end, null);
  near(sellers[1].mtoe, tiny.slice(1).reduce((s, a) => s + a.mtoe, 0));
  assert.equal(buyers.length, 2);
  assert.equal(bands.length, 13);
  const one = diagramLayout(bySize([arc('A', 'X', 1000), arc('B', 'X', 1)]), { height: 460, join: 0.015 });
  assert.deepEqual(one.sellers.map((e) => e.name), ['A', 'B']);
  // the rest can be more than a named end, and still comes last
  const many = diagramLayout(bySize([arc('A', 'X', 90), arc('B', 'X', 3), ...Array.from({ length: 9 }, (_, i) => arc(`s${i}`, 'X', 1))]), { height: 460, join: 0.015 });
  assert.deepEqual(many.sellers.map((e) => e.name), ['A', 'B', '9 others']);
});

test('the main flows are those of the map and the list', () => {
  const { bands } = diagramLayout(tiny, { height: 460, join: 0 });
  assert.equal(bands.length, 13);
  assert.deepEqual(new Set(bands.filter((b) => b.main).map((b) => b.arc.id)), new Set(shownArcs(tiny, false).map((a) => a.id)));
  assert.equal(bands.filter((b) => b.main).length, MAIN_FLOWS);
});

test('no flows: nothing, and no NaN', () => {
  assert.deepEqual(diagramLayout([], { height: 400, join: 0.015 }), { sellers: [], buyers: [], bands: [], height: 0 });
});

test('a band runs from the left bar to the right one', () => {
  const { bands } = diagramLayout(some, { height: 300, join: 0 });
  const d = bandPath(bands[0], 367, 8);
  assert.match(d, /^M8 /);
  assert.match(d, / 359 /);
  assert.doesNotMatch(d, /NaN/);
});
