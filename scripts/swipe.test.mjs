import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisOf, isEdge, turns } from '../src/lib/swipeCore.ts';

const slanted = (deg, r = 20) => axisOf(r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180));

test('the way the finger mostly moves decides, either way round', () => {
  for (const deg of [0, 20, 30, 40, -35, 180, 145]) assert.equal(slanted(deg), 'x', `${deg}°`);
  for (const deg of [50, 70, 90, -90, 120]) assert.equal(slanted(deg), 'y', `${deg}°`);
});

test('a finger that has hardly moved decides nothing', () => {
  assert.equal(axisOf(3, 4), null);
  assert.equal(axisOf(0, 0), null);
});

test('far enough turns the page', () => {
  assert.equal(turns({ along: 80, across: 0, v: 0 }), true);
  assert.equal(turns({ along: 60, across: 0, v: 0 }), false);
  assert.equal(turns({ along: 120, across: 85, v: 0 }), true, 'a thumb moves in an arc');
});

test('a flick turns it sooner, a twitch does not', () => {
  assert.equal(turns({ along: 40, across: 10, v: 0.8 }), true);
  assert.equal(turns({ along: 14, across: 0, v: 0.8 }), false);
});

test('pulled back before letting go, or ended up or down: the page stays', () => {
  assert.equal(turns({ along: 90, across: 0, v: -0.6 }), false);
  assert.equal(turns({ along: 80, across: 120, v: 0 }), false);
  assert.equal(turns({ along: -100, across: 0, v: -1 }), false);
});

test("the screen's edges are the system's", () => {
  assert.equal(isEdge(10, 390), true);
  assert.equal(isEdge(380, 390), true);
  assert.equal(isEdge(100, 390), false);
});
