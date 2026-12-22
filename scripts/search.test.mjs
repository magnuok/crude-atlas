import test from 'node:test';
import assert from 'node:assert/strict';
import { byScore, matchRank, mergeNearby } from '../src/lib/searchCore.mjs';

test('matchRank: exact, start, word start, anywhere', () => {
  assert.equal(matchRank('troll', 'troll'), 0);
  assert.equal(matchRank('troll a', 'troll'), 10);
  assert.equal(matchRank('flaring – troll', 'troll'), 20);
  assert.equal(matchRank('petrolls', 'troll'), 30);
  assert.equal(matchRank('ekofisk', 'troll'), -1);
});

test('matchRank: one letter only matches the start of a name', () => {
  assert.equal(matchRank('troll', 't'), 10);
  assert.equal(matchRank('statfjord', 't'), -1);
});

const at = (name, lon, lat, kind = 'flare') => ({ kind, name, sub: 'Norway', c: [lon, lat] });

test('mergeNearby counts same-named neighbours and keeps far ones and other kinds apart', () => {
  const out = mergeNearby([at('Statfjord', 1.8, 61.2), at('Statfjord', 1.9, 61.3), at('Statfjord', 9, 61), at('Statfjord', 1.8, 61.2, 'field')], (r) => r.c);
  assert.deepEqual(out.map((r) => [r.kind, r.sub]), [['flare', 'Norway · 2 sites'], ['flare', 'Norway'], ['field', 'Norway']]);
  assert.equal(mergeNearby([{ ...at('Norway', 0, 0), c: null }, { ...at('Norway', 0, 0), c: null }], (r) => r.c).length, 2);
});

test('mergeNearby stays fast with as many matches as two letters give', () => {
  const many = Array.from({ length: 30000 }, (_, i) => ({ ...at(`Name ${i}`, i % 180, i % 60), score: i % 40 })).sort(byScore);
  const t = performance.now();
  assert.equal(mergeNearby(many, (r) => r.c).length, 30000);
  assert.ok(performance.now() - t < 500); // comparing every pair took seconds
});
