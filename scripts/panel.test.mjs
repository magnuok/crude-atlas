import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPanelWidth, dropEdge, isNarrowMap, isWidePanel, maxPanelWidth, PANEL_W, RAIL_W } from '../src/lib/panelCore.ts';

test('the panel keeps a usable width and leaves room for the map', () => {
  assert.equal(clampPanelWidth(100, 1700), 340);
  assert.equal(clampPanelWidth(5000, 1700), maxPanelWidth(1700));
  assert.equal(1700 - RAIL_W - maxPanelWidth(1700), 480);
  assert.equal(clampPanelWidth('nonsense', 1700), PANEL_W);
  assert.equal(maxPanelWidth(951), PANEL_W); // an open iPhone Duo on its side: the default
  assert.equal(maxPanelWidth(820), 360); // an iPad held upright: narrower, or there would be hardly any map
  assert.equal(clampPanelWidth(PANEL_W, 820), 360);
});

test('dragging the edge sets the width; well past the widest it becomes a full page', () => {
  assert.deepEqual(dropEdge(RAIL_W + 600, 1700), { width: 600, full: false });
  assert.deepEqual(dropEdge(1650, 1700), { width: maxPanelWidth(1700), full: true });
  assert.equal(isWidePanel(800), true);
  assert.equal(isWidePanel(PANEL_W), false);
});

test('beside little map, what lies on it is laid out as on a phone', () => {
  assert.equal(isNarrowMap(951 - RAIL_W - PANEL_W - 12), true);
  assert.equal(isNarrowMap(951 - RAIL_W), false);
  assert.equal(isNarrowMap(1180 - RAIL_W - PANEL_W - 12), false);
});
