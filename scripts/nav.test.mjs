import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openedFrom, pageKey, paramsFromState, stateFromParams, shouldPush, createUrlWriter } from '../src/lib/navCore.ts';

const base = { tab: 'explore', lens: 'oilgas', where: 'world', browse: null, id: null, company: null, about: false, focus: null, country: null, year: null };
const list = { ...base, browse: { what: 'fields', where: 'world', sort: 'oe12' } };

test('a sort change is not a new page', () => {
  assert.equal(shouldPush(list, { ...list, browse: { ...list.browse, sort: 'start' } }), false);
  assert.equal(pageKey(list), pageKey({ ...list, where: 'c:NO', focus: 'NO' }));
});

test('list → feature is a new page', () => {
  assert.equal(shouldPush(list, { ...list, id: 'no-field-1' }), true);
  assert.equal(shouldPush(base, list), true);
  assert.equal(shouldPush(base, { ...base, tab: 'companies' }), true);
});

test('a map click from one feature to another replaces', () => {
  assert.equal(shouldPush({ ...base, id: 'a' }, { ...base, id: 'b' }, { fromMap: true }), false);
  assert.equal(shouldPush({ ...base, id: 'a' }, { ...base, id: 'b' }), true);
  assert.equal(shouldPush(base, { ...base, id: 'b' }, { fromMap: true }), true);
});

test('where round-trips without a list', () => {
  const p = paramsFromState({ ...base, where: 'c:NO' });
  assert.deepEqual(p, { where: 'c:NO' });
  assert.equal(stateFromParams(new URLSearchParams(p), base).where, 'c:NO');
  assert.deepEqual(paramsFromState(base), {});
});

test('a full page is a page of its own, in the URL', () => {
  const page = { ...base, tab: 'companies', company: 'equinor' };
  assert.equal(shouldPush(page, { ...page, full: true }), true);
  assert.deepEqual(paramsFromState({ ...page, full: true }), { company: 'equinor', full: '1', tab: 'companies' });
  assert.equal(stateFromParams(new URLSearchParams('company=equinor&full=1'), base).full, true);
  assert.equal(stateFromParams(new URLSearchParams('company=equinor'), { ...base, full: true }).full, false);
});

test('old list links still parse', () => {
  const s = stateFromParams(new URLSearchParams('browse=fields&where=c:BR'), base);
  assert.equal(s.browse.what, 'fields');
  assert.equal(s.where, 'c:BR');
  assert.deepEqual(paramsFromState(s), { browse: 'fields', where: 'c:BR' });
});

test('tab=companies round-trips', () => {
  const p = paramsFromState({ ...base, tab: 'companies', company: 'equinor' });
  assert.equal(p.tab, 'companies');
  const s = stateFromParams(new URLSearchParams(p), base);
  assert.equal(s.tab, 'companies');
  assert.equal(s.company, 'equinor');
  assert.equal(stateFromParams(new URLSearchParams('company=equinor'), base).tab, 'companies');
});

test('Insights: the country is in the link, and each one is a page', () => {
  const page = { ...base, tab: 'insights' };
  assert.deepEqual(paramsFromState(page), { tab: 'insights' });
  assert.deepEqual(paramsFromState({ ...page, of: 'CHN' }), { tab: 'insights', of: 'CHN' });
  assert.deepEqual(paramsFromState({ ...base, of: 'CHN' }), {});
  const s = stateFromParams(new URLSearchParams('tab=insights&of=CHN'), base);
  assert.deepEqual([s.tab, s.of], ['insights', 'CHN']);
  assert.equal(stateFromParams(new URLSearchParams('tab=insights&of=<b>'), base).of, null);
  assert.equal(stateFromParams(new URLSearchParams('tab=companies&of=CHN'), { ...base, of: 'NOR' }).of, null);
  assert.equal(shouldPush(page, { ...page, of: 'CHN' }), true);
  assert.equal(pageKey(base), pageKey({ ...base, of: 'CHN' }));
});

test('a trade region is a page; a country opened from it keeps it, so back leads there', () => {
  const energy = { ...base, lens: 'energy' };
  assert.deepEqual(paramsFromState({ ...energy, trade: 'eu' }), { trade: 'eu', lens: 'energy' });
  assert.deepEqual(paramsFromState({ ...energy, trade: 'eu', country: 'NOR' }), { country: 'NOR', trade: 'eu' });
  assert.deepEqual(paramsFromState({ ...base, trade: 'eu' }), {});
  assert.equal(shouldPush(energy, { ...energy, trade: 'eu' }), true);
  assert.equal(shouldPush({ ...energy, trade: 'eu' }, { ...energy, trade: 'eu', country: 'NOR' }), true);
  const s = stateFromParams(new URLSearchParams('country=NOR&trade=eu'), base);
  assert.deepEqual([s.lens, s.country, s.trade], ['energy', 'NOR', 'eu']);
  assert.equal(stateFromParams(new URLSearchParams('trade=eu'), base).lens, 'energy');
  assert.equal(stateFromParams(new URLSearchParams('trade=moon'), base).trade, null);
});

test('lens, year, country and about round-trip as App writes them', () => {
  assert.deepEqual(paramsFromState({ ...base, lens: 'emissions' }), { lens: 'emissions' });
  assert.deepEqual(paramsFromState({ ...base, lens: 'history', year: 1990 }), { year: '1990' });
  assert.deepEqual(paramsFromState({ ...base, lens: 'energy', country: 'NOR' }), { country: 'NOR' });
  assert.deepEqual(paramsFromState({ ...base, lens: 'energy' }), { lens: 'energy' });
  assert.deepEqual(paramsFromState({ ...base, about: true }), { tab: 'data' });
  for (const p of [{ lens: 'emissions' }, { year: '1990' }, { country: 'NOR' }, { tab: 'data' }, { id: 'x', focus: 'NO', where: 'c:NO' }]) {
    assert.deepEqual(paramsFromState(stateFromParams(new URLSearchParams(p), base)), p);
  }
  // a list belongs to Oil & gas Explore: not written elsewhere
  assert.deepEqual(paramsFromState({ ...list, tab: 'companies' }), { tab: 'companies' });
});

test('the official statistics page is a page and round-trips', () => {
  const s = { ...base, where: 'c:NO', stats: 'no' };
  assert.equal(shouldPush({ ...base, where: 'c:NO' }, s), true);
  assert.deepEqual(paramsFromState(s), { where: 'c:NO', stats: 'no' });
  assert.equal(stateFromParams(new URLSearchParams('where=c:NO&stats=no'), base).stats, 'no');
  assert.equal(stateFromParams(new URLSearchParams('where=c:NO'), base).stats, null);
});

test('a country in Energy & trade is a page', () => {
  const energy = { ...base, lens: 'energy' };
  assert.equal(shouldPush(energy, { ...energy, country: 'NOR' }), true);
  assert.equal(shouldPush({ ...energy, country: 'NOR' }, { ...energy, country: 'NOR', year: null }), false);
});

// ---- URL writer: browsers throw after ~100 history calls in 10 s (Safari, Firefox) – dragging the timeline made one per year
function fakeHistory({ throws = false } = {}) {
  const calls = [];
  const api = {
    calls,
    pushState: (state, _t, url) => { if (throws) throw new DOMException('too many', 'SecurityError'); calls.push(['push', String(url), state]); },
    replaceState: (state, _t, url) => { if (throws) throw new DOMException('too many', 'SecurityError'); calls.push(['replace', String(url), state]); },
  };
  return api;
}
function fakeClock() {
  let now = 0;
  const timers = [];
  return {
    now: () => now,
    setTimeout: (fn, ms) => { const t = { at: now + ms, fn }; timers.push(t); return t; },
    clearTimeout: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    advance(ms) {
      now += ms;
      for (const t of [...timers].sort((a, b) => a.at - b.at)) if (t.at <= now) { timers.splice(timers.indexOf(t), 1); t.fn(); }
    },
  };
}

test('urlWriter: a run of replaces writes the first at once and the last when it settles', () => {
  const h = fakeHistory(), clock = fakeClock();
  const w = createUrlWriter(h, { ...clock, interval: 300 });
  for (let y = 1900; y <= 2024; y++) { w.replace({ y }, `?year=${y}`); clock.advance(5); }
  assert.deepEqual(h.calls.map((c) => c[1]), ['?year=1900']);
  clock.advance(300);
  assert.deepEqual(h.calls.map((c) => c[1]), ['?year=1900', '?year=2024']);
  assert.deepEqual(h.calls[1][2], { y: 2024 });
});

test('urlWriter: a push writes at once, after the replace still waiting', () => {
  const h = fakeHistory(), clock = fakeClock();
  const w = createUrlWriter(h, { ...clock, interval: 300 });
  w.replace({}, '?year=1950');
  w.replace({}, '?year=1960');
  w.push({}, '?id=x');
  assert.deepEqual(h.calls.map((c) => c[0] + ' ' + c[1]), ['replace ?year=1950', 'replace ?year=1960', 'push ?id=x']);
  clock.advance(1000);
  assert.equal(h.calls.length, 3);
});

test('urlWriter: a browser refusing the call does not throw (the app must not go blank)', () => {
  const h = fakeHistory({ throws: true }), clock = fakeClock();
  const w = createUrlWriter(h, { ...clock, interval: 300 });
  assert.doesNotThrow(() => { w.replace({}, '?a'); w.replace({}, '?b'); w.push({}, '?c'); clock.advance(1000); });
});

test('urlWriter: a delayed write is made fresh when written (the map moved its #map= hash meanwhile)', () => {
  const h = fakeHistory(), clock = fakeClock();
  let hash = '#map=2/0/0';
  const w = createUrlWriter(h, { ...clock, interval: 300, freshen: (url) => `${String(url).split('#')[0]}${hash}` });
  w.replace({}, '?year=1950#map=2/0/0');
  w.replace({}, '?year=1960#map=2/0/0');
  hash = '#map=5/60/10';
  clock.advance(300);
  assert.deepEqual(h.calls.map((c) => c[1]), ['?year=1950#map=2/0/0', '?year=1960#map=5/60/10']);
});

test('tab=mine round-trips', () => {
  const p = paramsFromState({ ...base, tab: 'mine' });
  assert.deepEqual(p, { tab: 'mine' });
  assert.equal(stateFromParams(new URLSearchParams(p), base).tab, 'mine');
});

test('a country report is its own page in the URL', () => {
  const s = { ...base, report: 'NO' };
  assert.deepEqual(paramsFromState(s), { report: 'NO' });
  assert.equal(stateFromParams(new URLSearchParams('report=NO'), base).report, 'NO');
  assert.equal(stateFromParams(new URLSearchParams('report=norway'), base).report, null);
  assert.equal(shouldPush(base, s), true);
  assert.equal(shouldPush(s, { ...s, where: 'c:NO' }), false);
});

test('Saved and Near me are one page: switching between them replaces', () => {
  const mine = { ...base, tab: 'mine' };
  assert.equal(shouldPush(mine, { ...mine, tab: 'nearby' }), false);
  assert.equal(shouldPush({ ...mine, tab: 'nearby' }, mine), false);
  assert.equal(shouldPush(base, { ...base, tab: 'nearby' }), true);
});

test('a basin report is its own page in the URL', () => {
  const s = { ...base, report: 'b:permian' };
  assert.deepEqual(paramsFromState(s), { report: 'b:permian' });
  assert.equal(stateFromParams(new URLSearchParams('report=b:permian'), base).report, 'b:permian');
  assert.equal(stateFromParams(new URLSearchParams('report=b:Perm ian'), base).report, null);
});

test('"‹" goes back in the history only to the page it names', () => {
  const energy = { ...base, lens: 'energy' };
  const europe = { ...energy, trade: 'eu' };
  const norway = { ...europe, country: 'NOR' };
  // Europe → Norway → France: France was opened from Norway, not from Europe
  assert.equal(openedFrom({ ca: true, depth: 2, from: pageKey(europe) }, europe), true);
  assert.equal(openedFrom({ ca: true, depth: 3, from: pageKey(norway) }, europe), false);
  // a sort or a place changed on that page since: still that page
  assert.equal(openedFrom({ ca: true, depth: 2, from: pageKey(europe) }, { ...europe, where: 'c:NO' }), true);
  // entries from before, and of others
  assert.equal(openedFrom({ ca: true, depth: 2 }, europe), false);
  assert.equal(openedFrom(null, europe), false);
});

test('the Prices page of Countries & trade: a page of its own, in the URL', () => {
  const world = { ...base, lens: 'energy' };
  const prices = { ...world, prices: true };
  assert.equal(shouldPush(world, prices), true);
  assert.deepEqual(paramsFromState(prices), { lens: 'energy', prices: '1' });
  assert.equal(stateFromParams(new URLSearchParams('lens=energy&prices=1'), base).prices, true);
  assert.equal(stateFromParams(new URLSearchParams('lens=energy'), prices).prices, false);
});

test('prices belong to the world page: not to a country, a region or another view', () => {
  const open = { ...base, lens: 'energy', prices: true };
  assert.equal(pageKey({ ...open, country: 'NOR' }), pageKey({ ...open, country: 'NOR', prices: false }));
  assert.deepEqual(paramsFromState({ ...open, trade: 'eu' }), { trade: 'eu', lens: 'energy' });
  assert.deepEqual(paramsFromState({ ...open, lens: 'oilgas' }), {});
  for (const q of ['lens=energy&country=NOR&prices=1', 'lens=energy&trade=eu&prices=1', 'lens=emissions&prices=1', 'prices=1']) {
    assert.equal(stateFromParams(new URLSearchParams(q), base).prices, false, q);
  }
});
