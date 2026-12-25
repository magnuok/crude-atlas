import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRAWN_LAYERS, boxCentre, boxPx, nearLon, nearestOnLines, needsMarker, boxGeometry, hasPosition } from '../src/map/markerCore.ts';

const sverdrup = [2.4178, 58.6582, 2.7896, 58.9234];

test('an area keeps its outline while it is large enough to see', () => {
  const at = (zoom) => needsMarker({ zoom, px: boxPx(sverdrup, zoom), area: true, point: false });
  assert.equal(at(9), false);
  assert.equal(at(6.5), false);
  assert.equal(at(4.2), true, 'a few pixels');
  assert.equal(at(1.5), true);
});

test('a point is marked from the overview of the basins on out', () => {
  assert.equal(needsMarker({ zoom: 5, px: 0, area: false, point: true }), false);
  assert.equal(needsMarker({ zoom: 3.9, px: 0, area: false, point: true }), true);
});

test('what the map does not draw is marked at any zoom', () => {
  assert.equal(needsMarker({ zoom: 11, px: 400, area: false, point: false }), true);
});

test('a long pipeline needs no marker while its line is drawn', () => {
  const asgard = [4.0795, 59.3329, 6.8, 65.1064];
  assert.equal(needsMarker({ zoom: 3.2, px: boxPx(asgard, 3.2), area: true, point: false }), false);
  assert.equal(needsMarker({ zoom: 2.8, px: boxPx(asgard, 2.8), area: false, point: false }), true);
});

test('size on screen: 512 px round the world at zoom 0, twice as much a zoom closer', () => {
  assert.equal(boxPx([-180, 0, 180, 0], 0), 512);
  assert.equal(boxPx([0, 0, 90, 0], 1), 256);
  assert.ok(boxPx([0, 60, 0, 61], 5) > boxPx([0, 0, 0, 1], 5), 'Mercator stretches the north');
});

test('without a position there is nothing to mark', () => {
  assert.equal(boxCentre(null), null);
  assert.equal(boxCentre([null, null, null, null]), null);
  assert.equal(boxCentre([Infinity, Infinity, -Infinity, -Infinity]), null);
  assert.deepEqual(boxCentre([2, 58, 4, 60]), [3, 59]);
});

test('an object without a position has no geometry to open in a map app or fly to', () => {
  const none = boxGeometry([null, null, null, null]);
  assert.deepEqual(none, { type: 'GeometryCollection', geometries: [] });
  assert.deepEqual(boxGeometry([3, 60, 3, 60]), { type: 'Point', coordinates: [3, 60] });
  assert.equal(boxGeometry(sverdrup).type, 'Polygon');
  assert.equal(hasPosition([null, null, null, null]), false, 'as search gives it');
  assert.equal(hasPosition([Infinity, Infinity, -Infinity, -Infinity]), false, 'the box around no geometry');
  assert.equal(hasPosition(sverdrup), true);
});

test('a pipeline is marked on its line, not beside it', () => {
  // an L: the middle of its box is far from the line
  assert.deepEqual(nearestOnLines([[[0, 0], [0, 10], [10, 10]]], [2, 6]), [0, 6]);
  assert.deepEqual(nearestOnLines([[[0, 0], [1, 0]], [[5, 5], [5, 7]]], [6, 6]), [5, 6], 'pieces of several tiles');
  assert.equal(nearestOnLines([], [1, 1]), null);
  assert.deepEqual(nearestOnLines([[[3, 3], [3, 3]]], [1, 1]), [3, 3], 'a piece without length');
});

test('across the date line: the copy of the world the map is centred on', () => {
  assert.equal(nearLon(-170, 175), 190);
  assert.equal(nearLon(170, -175), -190);
  assert.equal(nearLon(2.6, 10), 2.6);
});

test('the layers asked for are layers of the map', () => {
  const source = ['layers', 'vessels'].map((f) => readFileSync(new URL(`../src/map/${f}.ts`, import.meta.url), 'utf8')).join('');
  for (const [kind, { area, point }] of Object.entries(DRAWN_LAYERS)) {
    assert.ok(area.length + point.length > 0, kind);
    for (const id of [...area, ...point]) assert.ok(source.includes(`'${id}'`), `${kind}: ${id}`);
  }
  for (const kind of ['field', 'discovery', 'facility', 'pipeline', 'wellbore', 'licence', 'flare', 'emission', 'storage', 'vessel']) assert.ok(kind in DRAWN_LAYERS, kind);
});
