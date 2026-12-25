import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterDrag, createSpeed, isDrag, tapped } from '../src/lib/sheetCore.ts';

/** an iPhone 13: 390 × 844 */
const sizes = { peek: 78, half: 405, full: 824 };
const drop = (from, dh, v = 0) => afterDrag({ from, h: sizes[from] + dh, v, sizes });

test('a short, slow drag moves the sheet one step', () => {
  assert.equal(drop('half', -45), 'peek');
  assert.equal(drop('peek', 45), 'half');
  assert.equal(drop('half', 45), 'full');
  assert.equal(drop('full', -45), 'half');
});

test('a drag that is hardly one snaps back', () => {
  for (const from of ['peek', 'half', 'full']) {
    assert.equal(drop(from, 20), from);
    assert.equal(drop(from, -20), from);
  }
});

test('a flick moves it a step, however short', () => {
  assert.equal(drop('half', -15, -0.8), 'peek');
  assert.equal(drop('peek', 15, 0.8), 'half');
});

test('a long drag ends at the nearest height', () => {
  assert.equal(drop('full', -650), 'peek');
  assert.equal(drop('peek', 700), 'full');
  assert.equal(drop('peek', 300), 'half');
});

test('dragged one way and flicked back, it goes where it was thrown', () => {
  assert.equal(drop('peek', 300, -2), 'peek');
  assert.equal(drop('half', -200, 0.8), 'half');
});

test('it never leaves its ends', () => {
  assert.equal(drop('peek', -60, -2), 'peek');
  assert.equal(drop('full', 60, 2), 'full');
});

test('a tap opens or closes, and leaves full screen for half', () => {
  assert.equal(tapped('peek'), 'half');
  assert.equal(tapped('half'), 'peek');
  assert.equal(tapped('full'), 'half');
});

test('an unsteady tap is still a tap', () => {
  assert.equal(isDrag(3, 8), false);
  assert.equal(isDrag(0, 12), false);
  assert.equal(isDrag(0, 14), true);
  assert.equal(isDrag(0, -14), true);
  assert.equal(isDrag(30, 12), false, 'sideways: not the sheet');
});

test('the speed is that of the last moment, none after a rest', () => {
  const s = createSpeed();
  for (let i = 0; i <= 5; i++) s.add(500 + i * 10, i * 10);
  assert.ok(Math.abs(s.at(50) - -1) < 0.01, 'downwards is negative');
  assert.equal(s.at(400), 0);
});
