import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, statusParts } from '../src/lib/statusCore.mjs';

const NOW = Date.parse('2026-12-17T17:00:00Z');

test('ago rounds to minutes, hours and days', () => {
  assert.equal(ago(20 * 1000), 'just now');
  assert.equal(ago(5 * 60 * 1000), '5 min ago');
  assert.equal(ago(2 * 3600 * 1000 + 10 * 60 * 1000), '2 h ago');
  assert.equal(ago(3 * 86400 * 1000), '3 days ago');
  assert.equal(ago(86400 * 1000), '1 day ago');
});

test('the status line names the producing fields and their production in view', () => {
  assert.deepEqual(statusParts({ producing: 103, kboed: 4321, now: NOW }), ['103 producing fields', '4.3 Mboe/d in view']);
  assert.deepEqual(statusParts({ producing: 1, kboed: 12.4, now: NOW }), ['1 producing field', '12 kboe/d in view']);
  assert.deepEqual(statusParts({ producing: 1525, kboed: 167012, now: NOW }), ['1,525 producing fields', '167 Mboe/d in view']);
});

test('tankers and the age of the AIS file only when they are known', () => {
  assert.deepEqual(statusParts({ producing: 2, kboed: 50, tankers: 171, aisAt: '2026-12-17T15:00:00Z', now: NOW }), ['2 producing fields', '50 kboe/d in view', '171 tankers', 'AIS 2 h ago']);
  assert.deepEqual(statusParts({ producing: 2, kboed: 50, tankers: 1, now: NOW }), ['2 producing fields', '50 kboe/d in view', '1 tanker']);
});

test('nothing producing in view says so', () => {
  assert.deepEqual(statusParts({ producing: 0, kboed: 0, now: NOW }), ['No producing fields in view']);
});

test('the compact line (phones) keeps it short: no "in view", no AIS age', () => {
  assert.deepEqual(statusParts({ producing: 1525, kboed: 167012, tankers: 171, aisAt: '2026-12-17T15:00:00Z', now: NOW, compact: true }), ['1,525 fields', '167 Mboe/d', '171 tankers']);
  assert.deepEqual(statusParts({ producing: 0, kboed: 0, now: NOW, compact: true }), ['No producing fields here']);
});

test('the whole world in view: its official production, not the sum of the fields', () => {
  const official = { oilKbd: 103620.9, gasBcm: 4269.757 };
  assert.deepEqual(statusParts({ producing: 6810, kboed: 158306, now: NOW, official }), ['Whole world', '103.6 Mb/d oil', '4,270 bcm/yr gas']);
  assert.deepEqual(statusParts({ producing: null, kboed: 0, now: NOW, official, compact: true }), ['103.6 Mb/d oil', '4,270 bcm/yr gas']);
});

test('no number until the fields in view are counted', () => {
  assert.deepEqual(statusParts({ producing: null, kboed: 0, now: NOW }), ['Counting the fields in view…']);
});
