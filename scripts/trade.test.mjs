import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ISO3 } from '../shared/iso3166.mjs';
import {
  MAIN_FLOWS, TRADE_REGIONS, arcLine, arcMark, arcText, arcsBox, drawnScope, flowParts, onlyLng, regionOf, regionTotals, scopeKey, shareHeadline, shares, shownArcs, toMtoe, topPair, tradeYears, tradeArcs, tradeCrumbs, letGo, unlisted, volumeText,
} from '../src/lib/tradeCore.ts';

const node = (id, name, lon, lat, code) => ({ id, name, lon, lat, ...(code ? { code } : { aggregate: true }) });
const flow = (from, to, fuel, value) => ({ from, to, fuel, year: 2024, value, unit: fuel === 'lng' || fuel === 'pipeline' ? 'bcm' : 'Mt', mtoe: fuel === 'lng' || fuel === 'pipeline' ? value * 0.86 : value });
const trade = {
  source: '', sourceUrl: '', licence: '', fetchedAt: '', years: { oil: 2024, gas: 2024 }, units: {}, note: '',
  nodes: [
    node('SAU', 'Saudi Arabia', 44, 24, 'SAU'), node('QAT', 'Qatar', 51, 25, 'QAT'), node('CHN', 'China', 105, 33, 'CHN'), node('JPN', 'Japan', 138, 36, 'JPN'),
    node('USA', 'United States', -98, 40, 'USA'), node('CAN', 'Canada', -102, 60, 'CAN'), node('NOR', 'Norway', 9, 61, 'NOR'), node('eu', 'Europe', 10, 50), node('eu-eu', 'European Union', 10, 50),
  ],
  flows: [
    flow('SAU', 'CHN', 'crude', 80), flow('SAU', 'CHN', 'products', 5), flow('SAU', 'JPN', 'crude', 50), flow('QAT', 'CHN', 'lng', 20), flow('QAT', 'CHN', 'crude', 3),
    flow('CAN', 'USA', 'crude', 195), flow('USA', 'CHN', 'crude', 10), flow('USA', 'eu', 'crude', 90), flow('NOR', 'eu-eu', 'pipeline', 86), flow('SAU', 'eu', 'crude', 40),
  ],
};
const world = { kind: 'world' };
const ids = (arcs) => arcs.map((a) => `${a.from.id}>${a.to.id} ${a.group}`);

test('regionOf: every country of the world and every end the trade script can write has a region', () => {
  // territories without people or oil; the EIA's own codes
  const none = new Set(['ATA', 'BVT', 'HMD', 'ATF', 'SGS', 'IOT', 'UMI']);
  assert.deepEqual(Object.values(ISO3).filter((c) => !none.has(c) && !regionOf(c)), []);
  assert.equal(regionOf('XKS'), 'eu');
  const src = readFileSync(new URL('./fetch-trade.mjs', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const REGION_NODES'), src.indexOf('const GAS_AGGREGATES'));
  const sums = [...block.matchAll(/id: '([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(sums.length >= 20);
  assert.deepEqual(sums.filter((id) => !regionOf(id)), []);
  assert.deepEqual(['MEX', 'TUR', 'EGY', 'KAZ', 'AUS', 'meaf-other', 'cis-other'].map(regionOf), ['na', 'eu', 'af', 'cis', 'ap', 'af', 'cis']);
  assert.equal(regionOf('nowhere'), null);
});

test('world: flows between regions, one line per pair and fuel, those inside a region left out', () => {
  const arcs = tradeArcs(trade, 'total', world);
  assert.deepEqual(ids(arcs), ['r:me>r:ap oil', 'r:na>r:eu oil', 'r:me>r:eu oil', 'r:me>r:ap gas', 'r:na>r:ap oil']);
  assert.equal(arcs[0].mtoe, 138);
  assert.equal(arcs[3].value, 20);
  assert.equal(arcs[3].unit, 'bcm');
  assert.deepEqual(ids(tradeArcs(trade, 'gas', world)), ['r:me>r:ap gas']);
});

test('region: its own end split by country, the other end a whole region; the flows inside it as well', () => {
  assert.deepEqual(ids(tradeArcs(trade, 'oil', { kind: 'region', id: 'ap' })), ['r:me>CHN oil', 'r:me>JPN oil', 'r:na>CHN oil']);
  assert.deepEqual(ids(tradeArcs(trade, 'oil', { kind: 'region', id: 'na' })), ['CAN>USA oil', 'USA>r:eu oil', 'USA>r:ap oil']);
});

test('country: its own flows only, crude and products of a partner together', () => {
  const arcs = tradeArcs(trade, 'total', { kind: 'country', code: 'CHN' });
  assert.deepEqual(ids(arcs), ['SAU>CHN oil', 'QAT>CHN gas', 'USA>CHN oil', 'QAT>CHN oil']);
  assert.equal(arcs[0].value, 85);
  assert.equal(flowParts(arcs[0]), '80 Mt crude oil · 5 Mt oil products');
  assert.equal(arcText(arcs[0]), '85 Mt oil: 80 Mt crude oil · 5 Mt oil products');
  assert.equal(arcText(arcs[1]), '20 bcm LNG');
});

test('every step adds up to the same trade', () => {
  const sum = (arcs) => arcs.reduce((s, a) => s + a.mtoe, 0);
  const totals = regionTotals(trade, 'total');
  const out = TRADE_REGIONS.reduce((s, r) => s + totals.get(r.id).out, 0);
  assert.ok(Math.abs(sum(tradeArcs(trade, 'total', world)) - out) < 1e-6);
  assert.equal(totals.get('na').inside, 195);
  assert.equal(totals.get('ap').in, 80 + 5 + 50 + 20 * 0.86 + 3 + 10);
  for (const r of TRADE_REGIONS) {
    const t = totals.get(r.id);
    assert.ok(Math.abs(sum(tradeArcs(trade, 'total', { kind: 'region', id: r.id })) - (t.in + t.out + t.inside)) < 1e-6, r.id);
  }
});

test('an end nobody knows is left out', () => {
  const odd = { ...trade, nodes: [...trade.nodes, node('mars', 'Mars', 0, 0)], flows: [...trade.flows, flow('mars', 'CHN', 'crude', 500), flow('ghost', 'CHN', 'crude', 500)] };
  assert.deepEqual(ids(tradeArcs(odd, 'total', world)), ids(tradeArcs(trade, 'total', world)));
  assert.equal(tradeArcs(odd, 'total', { kind: 'country', code: 'CHN' }).length, 4);
});

test('main flows: the largest twelve; all: every one of the step', () => {
  const many = Array.from({ length: 20 }, (_, i) => i);
  assert.equal(MAIN_FLOWS, 12);
  assert.deepEqual(shownArcs(many, false), many.slice(0, 12));
  assert.equal(shownArcs(many, true).length, 20);
});

test('a country the source does not list for the chosen fuel: its region is drawn, and it is said which fuel', () => {
  const nor = { kind: 'country', code: 'NOR' };
  assert.deepEqual(drawnScope(trade, 'oil', nor), { kind: 'region', id: 'eu' });
  assert.deepEqual(drawnScope(trade, 'total', nor), nor);
  assert.deepEqual(drawnScope(trade, 'oil', world), world);
  const energy = { code: 'NOR', name: 'Norway', oilProductionTwh: 1177, gasProductionTwh: 1427 };
  assert.deepEqual(unlisted(trade, energy, 'total'), ['oil']);
  assert.deepEqual(unlisted(trade, energy, 'gas'), []);
  assert.deepEqual(unlisted(trade, { code: 'DEU', name: 'Germany', oilConsumptionTwh: 1, gasConsumptionTwh: 1 }, 'total'), ['oil', 'gas']);
  // neither made nor used: nothing to explain
  assert.deepEqual(unlisted(trade, { code: 'BTN', name: 'Bhutan', oilConsumptionTwh: 1 }, 'gas'), []);
});

test('a country whose pipeline gas the source counts in a sum only: what is listed is its LNG', () => {
  const t = {
    ...trade,
    nodes: [...trade.nodes, node('ITA', 'Italy', 12, 43, 'ITA')],
    flows: [...trade.flows, flow('QAT', 'ITA', 'lng', 7), flow('QAT', 'JPN', 'lng', 9), flow('CAN', 'USA', 'pipeline', 87)],
  };
  assert.equal(onlyLng(t, 'ITA', 'gas'), true);
  assert.equal(onlyLng(t, 'ITA', 'total'), true);
  assert.equal(onlyLng(t, 'ITA', 'oil'), false);
  // no pipeline gas goes to any sum of its region: LNG is all it buys, as far as the source knows
  assert.equal(onlyLng(t, 'JPN', 'gas'), false);
  // buys by pipeline and is listed for it; sells only; not listed at all
  assert.deepEqual(['USA', 'NOR', 'DEU'].map((c) => onlyLng(t, c, 'gas')), [false, false, false]);
});

const buying = (flows, extra = []) => ({ ...trade, nodes: [...trade.nodes, node('ITA', 'Italy', 12, 43, 'ITA'), node('ARE', 'United Arab Emirates', 54, 24, 'ARE'), node('RUS', 'Russia', 97, 62, 'RUS'), node('me-other', 'Other Middle East', 50, 30), ...extra], flows });
const china = { code: 'CHN', name: 'China' };

test('shares: how the purchases of a country are divided, per fuel', () => {
  const s = shares(trade, 'CHN', 'oil', 'buys');
  assert.equal(s.total, 98);
  assert.equal(s.unit, 'Mt');
  // crude and products of a supplier are one row
  assert.deepEqual(s.rows.map((r) => [r.arc.from.id, r.arc.value]), [['SAU', 85], ['USA', 10], ['QAT', 3]]);
  assert.ok(Math.abs(s.rows.reduce((q, r) => q + r.share, 0) - 1) < 1e-9);
  assert.equal(shares(trade, 'SAU', 'oil', 'sells').rows.find((r) => r.arc.to.id === 'eu').sum, true);
  // only shipped gas is listed: what comes by pipeline may be counted in a sum (Italy, Egypt)
  assert.equal(shares(trade, 'CHN', 'gas', 'buys').what, 'LNG');
  assert.equal(s.what, 'oil');
  assert.equal(shares(trade, 'NOR', 'gas', 'sells').what, 'gas');
  assert.equal(shares(trade, 'QAT', 'gas', 'sells').what, 'gas');
  assert.equal(shares(trade, 'SAU', 'oil', 'buys'), null);
  assert.equal(shares(trade, 'DEU', 'gas', 'buys'), null);
});

test('share headline: the largest partner that is a country, in its main direction', () => {
  const same = buying([flow('me-other', 'CHN', 'crude', 40), flow('RUS', 'CHN', 'crude', 35), flow('SAU', 'CHN', 'crude', 25), flow('RUS', 'CHN', 'pipeline', 30), flow('QAT', 'CHN', 'lng', 20)]);
  assert.equal(shareHeadline(same, china, 'total').text, 'China got 35 % of its oil imports and 60 % of its gas imports from Russia');
  assert.equal(shareHeadline(same, china, 'oil').text, 'China got 35 % of its oil imports from Russia');
  const two = buying([flow('ARE', 'JPN', 'crude', 36), flow('SAU', 'JPN', 'crude', 34), flow('USA', 'JPN', 'lng', 5)]);
  assert.equal(shareHeadline(two, { code: 'JPN', name: 'Japan' }, 'total').text, 'Japan got 51 % of its oil imports from the United Arab Emirates and all of its LNG imports from the United States');
  // a seller: where its exports go, not the little it buys
  const seller = buying([flow('SAU', 'CHN', 'crude', 60), flow('SAU', 'JPN', 'crude', 40), flow('ARE', 'SAU', 'products', 2)]);
  assert.equal(shareHeadline(seller, { code: 'SAU', name: 'Saudi Arabia' }, 'total').text, 'Saudi Arabia sent 60 % of its oil exports to China');
  const both = buying([flow('CAN', 'USA', 'crude', 90), flow('SAU', 'USA', 'crude', 10), flow('USA', 'JPN', 'lng', 50), flow('USA', 'CHN', 'lng', 50.1)]);
  assert.equal(shareHeadline(both, { code: 'USA', name: 'United States' }, 'total').text, 'The United States got 90 % of its oil imports from Canada and sent 50 % of its gas exports to China');
});

test('share headline: what it rests on', () => {
  const s = shareHeadline(buying([flow('RUS', 'CHN', 'crude', 35), flow('SAU', 'CHN', 'crude', 25)]), china, 'total');
  assert.deepEqual(s.parts.map((p) => [p.group, p.side, p.partner.id, p.shares.rows.length]), [['oil', 'buys', 'RUS', 2]]);
});

test('share headline: never a sum, never a crumb, never LNG passed off as all gas', () => {
  const sum = buying([flow('me-other', 'CHN', 'crude', 95), flow('RUS', 'CHN', 'crude', 5)]);
  assert.equal(shareHeadline(sum, china, 'oil'), null);
  const lng = buying([flow('NOR', 'eu-eu', 'pipeline', 86), flow('USA', 'ITA', 'lng', 9), flow('QAT', 'ITA', 'lng', 11)]);
  assert.equal(shareHeadline(lng, { code: 'ITA', name: 'Italy' }, 'total').text, 'Italy got 55 % of its LNG imports from Qatar');
  assert.equal(shareHeadline(trade, { code: 'DEU', name: 'Germany' }, 'total'), null);
});

test('the years of the trade figures, for the fuel chosen', () => {
  const t = { ...trade, years: { oil: 2024, gas: 2025 } };
  assert.equal(tradeYears(t, 'total'), 'oil 2024, gas 2025');
  assert.equal(tradeYears(t, 'oil'), 'oil 2024');
  assert.equal(tradeYears(t, 'gas'), 'gas 2025');
});

test('the headline: the pair with the most, oil and gas together', () => {
  const t = topPair(tradeArcs(trade, 'total', world));
  assert.equal(t.from.name, 'Middle East');
  assert.equal(t.to.name, 'Asia Pacific');
  assert.ok(Math.abs(t.share - (138 + 17.2) / (138 + 17.2 + 90 + 40 + 10)) < 1e-9);
  assert.equal(topPair([]), null);
});

test('lines: the short way over the Pacific, oil and gas apart, the arrowhead along the line', () => {
  const us = { lon: -100, lat: 40 }, cn = { lon: 105, lat: 33 };
  const line = arcLine(us, cn, 'oil');
  assert.deepEqual(line[0], [-100, 40]);
  assert.ok(Math.abs(line.at(-1)[0] - -255) < 1e-9);
  const mid = Math.floor(line.length / 2);
  assert.notDeepEqual(arcLine(us, cn, 'gas')[mid], line[mid]);
  // due east along the equator, bowed: the arrowhead points right, not left
  const m = arcMark(arcLine({ lon: 0, lat: 0 }, { lon: 60, lat: 0 }, 'oil'));
  assert.ok(Math.abs(m.angle) < 30, String(m.angle));
  assert.ok(m.at[0] > 30 && m.at[0] < 60);
  // due south on the screen is 90° clockwise from right
  const s = arcMark(arcLine({ lon: 0, lat: 40 }, { lon: 0, lat: -10 }, 'oil'));
  assert.ok(Math.abs(s.angle - 90) < 30, String(s.angle));
});

test('the box of the lines goes the short way round', () => {
  const arcs = tradeArcs(trade, 'oil', { kind: 'country', code: 'USA' });
  const [w, , e] = arcsBox(arcs);
  assert.ok(e - w < 290 && w < -180, `${w} ${e}`);
  assert.equal(arcsBox([]), null);
});

test('figures: the source’s units, and one unit to compare in', () => {
  assert.equal(volumeText({ value: 966.4, unit: 'Mt' }), '966 Mt');
  assert.equal(volumeText({ value: 1250, unit: 'Mt' }), '1,250 Mt');
  assert.equal(volumeText({ value: 7.36, unit: 'bcm' }), '7.4 bcm');
  assert.equal(Math.round(toMtoe(1163)), 100);
  assert.equal(toMtoe(undefined), undefined);
});

test('scopeKey tells the steps apart', () => {
  assert.deepEqual([world, { kind: 'region', id: 'eu' }, { kind: 'country', code: 'NOR' }].map(scopeKey), ['world', 'r:eu', 'NOR']);
});

test('the label on the map: the way from the world to what is open', () => {
  const nor = { code: 'NOR', name: 'Norway' };
  assert.deepEqual(tradeCrumbs(null, null), []);
  assert.deepEqual(tradeCrumbs(null, 'eu'), [{ name: 'World', to: 'world' }, { name: 'Europe', to: null }]);
  assert.deepEqual(tradeCrumbs(nor, null), [{ name: 'World', to: 'world' }, { name: 'Norway', to: null }]);
  assert.deepEqual(tradeCrumbs(nor, 'eu'), [{ name: 'World', to: 'world' }, { name: 'Europe', to: 'region' }, { name: 'Norway', to: null }]);
});

test('a click on the empty map and Esc let go of one thing at a time, the last one opened first', () => {
  assert.equal(letGo({ flow: true, object: true, trade: true }), 'flow');
  assert.equal(letGo({ flow: false, object: true, trade: true }), 'object');
  assert.equal(letGo({ flow: false, object: false, trade: true }), 'trade');
  assert.equal(letGo({ flow: false, object: false, trade: false }), null);
});
