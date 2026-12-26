// Run: node --test scripts/fit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitPadding, panForCover } from '../src/lib/fitCore.ts';

const pad = (top, bottom, left = 16, right = 16) => ({ top, bottom, left, right });
const room = (p, h) => h - p.top - p.bottom;

test('padding that leaves enough map is not touched', () => {
  assert.deepEqual(fitPadding(pad(120, 339), 390, 664), pad(120, 339));
  assert.deepEqual(fitPadding(pad(110, 40, 512, 40), 1440, 900), pad(110, 40, 512, 40));
});

test('a phone on its side: the search box and the sheet are higher than the screen, the map still gets room', () => {
  // 340 px high, sheet at half (200 px): 120 + 220 left nothing and the map could not start
  for (const h of [280, 340, 370]) {
    const p = fitPadding(pad(120, h - 120), 750, h);
    assert.ok(room(p, h) >= h * 0.3, `${h}: ${JSON.stringify(p)}`);
    assert.ok(p.top >= 0 && p.bottom >= 0);
  }
});

test('the sheet gives way before the search box', () => {
  const p = fitPadding(pad(130, 700), 390, 664);
  assert.equal(p.top, 130);
  assert.ok(room(p, 664) >= 0.3 * 664);
});

test('never negative, however small the map is', () => {
  for (const [w, h] of [[0, 0], [40, 40], [300, 100]]) {
    const p = fitPadding(pad(130, 230, 30, 80), w, h);
    for (const v of Object.values(p)) assert.ok(v >= 0, `${w}x${h}: ${JSON.stringify(p)}`);
  }
});

test('another layout: what was in the middle of the map in view stays there', () => {
  // an iPhone Duo opened: from a sheet of 290 px to a panel that takes 484 px at the left
  const [x, y] = panForCover({ left: 0, bottom: 290 }, { left: 484, bottom: 0 });
  assert.deepEqual([x, y], [-242, -145]);
  const back = panForCover({ left: 484, bottom: 0 }, { left: 0, bottom: 290 });
  assert.deepEqual(back, [242, 145]);
});
