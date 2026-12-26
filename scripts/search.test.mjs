import test from 'node:test';
import assert from 'node:assert/strict';
import { byScore, matchEntry, matchRank, mergeNearby, priceHistoryMatch, pricesMatch } from '../src/lib/searchCore.ts';

test('matchRank: exact, start, word start, anywhere', () => {
  assert.equal(matchRank('troll', 'troll'), 0);
  assert.equal(matchRank('troll a', 'troll'), 10);
  assert.equal(matchRank('flaring – troll', 'troll'), 20);
  assert.equal(matchRank('petrolls', 'troll'), 30);
  assert.equal(matchRank('ekofisk', 'troll'), -1);
});

test('matchEntry: also found by its licence number or operator, after every match in a name', () => {
  const also = 'el001 northern lights jv da';
  assert.equal(matchEntry('northern lights', also, 'northern'), matchRank('northern lights', 'northern'));
  const byLicence = matchEntry('northern lights', also, 'el001');
  assert.ok(byLicence > 30 && byLicence < 100, String(byLicence));
  // "EL001" typed whole beats a word that only contains the letters
  assert.ok(byLicence < matchEntry('northern lights', also, 'l001'));
  assert.equal(matchEntry('northern lights', also, 'troll'), -1);
  assert.equal(matchEntry('troll', undefined, 'el001'), -1);
  assert.equal(matchEntry('northern lights', also, 'e'), -1, 'one letter only matches the start of a name');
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

test('the prices are found by what people call them', () => {
  for (const q of ['oil price', 'oil prices', 'gas price', 'lng price', 'price', 'prices', 'brent', 'wti', 'henry hub', 'price of oil', 'brent price', 'ttf', 'oil cost', 'cost of gas']) assert.equal(pricesMatch(q), 0, q);
  for (const q of ['oil pr', 'gas pric', 'pric', 'henry']) assert.equal(pricesMatch(q), 10, q);
  // these are looked for in fields, plants and companies
  for (const q of ['', 'oil', 'oil ', 'gas', 'br', 'bren', 'lng', 'p', 'brent alpha', 'cost', 'gas co', 'tt', 'inflation']) assert.equal(pricesMatch(q), -1, q);
});

test('inflation leads to the prices through history', () => {
  for (const q of ['inflation', 'oil price history']) assert.equal(priceHistoryMatch(q), 0, q);
  assert.equal(priceHistoryMatch('infl'), 10);
  for (const q of ['', 'inf', 'oil price', 'inflation rate']) assert.equal(priceHistoryMatch(q), -1, q);
});
