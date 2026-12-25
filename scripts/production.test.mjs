// Run: node --test scripts/production.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createExpression, createPropertyExpression, latest as spec } from '@maplibre/maplibre-gl-style-spec';
import { basinLabelOffsets, basinRadius, circleShown, fieldRadius, hubRadius, isPart, markLabelAnchor, markLabelOffset, nameSize, productionFill, productionText, PART_LABELS_FROM } from '../src/lib/productionCore.ts';
import { partsForTiles } from './overlaps.mjs';

const ev = (expr, props = {}, zoom = 7) => {
  const e = createExpression(expr, 'test');
  assert.equal(e.result, 'success', JSON.stringify(e.value));
  return e.value.evaluateWithoutErrorHandling({ zoom }, { type: 1, properties: props });
};
const prop = (group, name, expr, props, zoom) => {
  const e = createPropertyExpression(expr, name, spec[group][name]);
  assert.equal(e.result, 'success', JSON.stringify(e.value));
  return e.value.evaluate({ zoom }, { type: 1, properties: props });
};
const oe = (kboed) => kboed / 17.23;
const ghawar = { id: 'g', name: 'Ghawar', oe12: oe(4488), areaKm2: 5300 };
const burgan = { id: 'b', name: 'Greater Burgan', oe12: oe(1354) };
const troll = { id: 't', name: 'Troll', oe12: oe(764), areaKm2: 700 };

test('radii: area follows production, nothing is capped, and they are at most about half of the old ones', () => {
  const r = (k, z = 8) => ev(fieldRadius(), { oe12: oe(k) }, z);
  assert.ok(Math.abs(r(4000) / r(1000) - 2) < 0.01);
  assert.ok(r(9900) > r(4500));
  assert.ok(r(4488) < 40);
  assert.ok(r(1) >= 2);
  const h = (k, z) => ev(hubRadius(), { oe12: oe(k) }, z);
  assert.ok(Math.abs(h(9900, 5) / h(2475, 5) - 2) < 0.01);
  // hubs hand over to single fields at zoom 7 at the same size
  assert.ok(Math.abs(h(4488, 7) - r(4488, 7)) < 0.5);
  const b = (k, z) => ev(basinRadius(), { kboed: k }, z);
  assert.ok(b(10700, 4) < 104 * 0.6 / 2);
});

test('company in focus: no share, no circle', () => {
  assert.equal(ev(fieldRadius(['*', ['get', 'oe12'], 0]), ghawar), 0);
});

test('a field shows its circle until its outline is the larger one', () => {
  const shown = (p, z) => ev(circleShown(), p, z);
  assert.equal(shown(ghawar, 3), true);
  assert.equal(shown(ghawar, 7), false);
  assert.equal(shown(troll, 7), false);
  assert.equal(shown({ oe12: oe(300), areaKm2: 5 }, 7), true, 'a tiny outline is hard to see');
  assert.equal(shown({ oe12: oe(300), areaKm2: 5 }, 12), false);
  for (const z of [3, 7, 12, 16]) assert.equal(shown(burgan, z), true, 'no outline: always');
});

test('names: beside the circle where there is one, on the field where there is none', () => {
  assert.equal(prop('layout_symbol', 'text-anchor', markLabelAnchor(), burgan, 7), 'top');
  assert.equal(prop('layout_symbol', 'text-anchor', markLabelAnchor(), ghawar, 7), 'center');
  assert.equal(prop('layout_symbol', 'text-radial-offset', markLabelOffset(), ghawar, 7), 0);
  assert.ok(prop('layout_symbol', 'text-radial-offset', markLabelOffset(), burgan, 7) > 0.8);
  // with a company in focus every field keeps its circle
  assert.equal(prop('layout_symbol', 'text-anchor', markLabelAnchor(true), ghawar, 7), 'top');
});

test('fill and name grow with production; parts stay faint', () => {
  const fill = (p) => ev(productionFill(), p);
  assert.ok(fill(ghawar) > fill(troll) && fill(troll) > fill({ oe12: 0 }));
  assert.ok(fill(ghawar) < 0.85);
  assert.ok(fill({ ...troll, sub: 1 }) < fill({ oe12: 0 }));
  for (const z of [5.5, 7, 9, 12]) {
    const size = (p) => prop('layout_symbol', 'text-size', nameSize(), p, z);
    assert.ok(size(ghawar) > size(troll) && size(troll) > size({ oe12: 0 }));
  }
});

test('close in, where one field fills the screen, the fill steps back; parts have small names', () => {
  assert.ok(ev(productionFill(), ghawar, 11) < 0.45);
  assert.ok(ev(productionFill(), ghawar, 11) > ev(productionFill(), { oe12: 0 }, 11));
  assert.equal(ev(productionFill((v) => ['case', true, 0.85, v]), ghawar, 8), 0.85);
  assert.ok(prop('layout_symbol', 'text-size', nameSize(), { ...ghawar, sub: 1 }, 9) <= 11);
});

test('output text: Mboe/d from 1000 kboe/d', () => {
  assert.equal(ev(productionText(), ghawar), '4.5 Mboe/d');
  assert.equal(ev(productionText(), troll), '764 kboe/d');
  assert.equal(ev(productionText(), { oe12: oe(999.7) }), '1.0 Mboe/d');
  assert.equal(ev(productionText(), { oe12: oe(1000) }), '1.0 Mboe/d');
});

test('basin names: beside the circle, the preferred side first', () => {
  const basins = [{ id: 'zagros', kboed: 6093 }, { id: 'nile', kboed: 2392 }];
  const at = (id, z) => prop('layout_symbol', 'text-variable-anchor-offset', basinLabelOffsets(basins), { id }, z).values;
  assert.equal(at('zagros', 3)[0], 'left'); // the name's left edge at the circle: to its right
  assert.ok(at('zagros', 3)[1][0] > 1);
  assert.equal(at('nile', 3)[0], 'top');
  assert.ok(at('nile', 3)[1][1] > 0);
  assert.ok(at('zagros', 3)[1][0] > at('zagros', 0)[1][0], 'grows with the circle');
});

test('parts are recognised, their names come in late', () => {
  assert.equal(ev(isPart, { sub: 2 }), true);
  assert.equal(ev(isPart, {}), false);
  assert.equal(PART_LABELS_FROM, 9);
});

test('partsForTiles: phases without production are parts too; a dormant field is no parent', () => {
  const pt = (id, name, oe12, operator) => ({ id, name, oe12, operator, lon: 52, lat: 26.7 });
  const parts = partsForTiles([
    pt('sp', 'South Pars', 300, 'POGC'), pt('p1', 'South Pars (Phase 1) Gas Phase', 11), pt('p13', 'South Pars (Phase 13) Gas Phase', 0),
    pt('x', 'Dormant', 0), pt('x1', 'Dormant (Phase 1) Gas Phase', 5),
  ]);
  assert.deepEqual([...parts].sort(), [['p1', 2], ['p13', 2]]);
  assert.deepEqual([...partsForTiles([pt('sp', 'South Pars', 300), pt('p1', 'South Pars (Phase 1) Gas Phase', 11)])], [['p1', 1]]);
});
