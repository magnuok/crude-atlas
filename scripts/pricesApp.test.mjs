import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gasMonths, changeText, dateText, dayRows, gasRows, dollarTicks, latest, notUpToDate, oilRows, priceIn, rowPrices, usd, usdExact, yearBefore, yearText } from '../src/lib/pricesCore.ts';

/** prices.json with a few years filled in */
const FROM = 1859, TO = 2026;
const list = (values) => Array.from({ length: TO - FROM + 1 }, (_, i) => values[FROM + i] ?? null);
const cpi = Array.from({ length: TO - FROM + 1 }, () => 100);
for (const [y, v] of [[1864, 15], [1959, 29], [1974, 50], [2025, 320], [2026, 330]]) cpi[y - FROM] = v;
const file = {
  fetchedAt: '2026-12-26T00:00:00Z', from: FROM, to: TO, baseYear: 2025, months: 11, cpi,
  oil: { us: list({ 1859: 16, 1860: 9.59, 1861: 0.49, 1864: 8, 1959: 2.9 }), brent: list({ 1960: 1.6, 1974: 11, 2025: 69.05, 2026: 96.94 }) },
  gas: { us: list({ 1960: 0.14, 2025: 3.5, 2026: 3.4 }), europe: list({ 1960: 0.4, 2025: 12, 2026: 19 }), japan: list({ 1977: 2.1, 2025: 12.04 }) },
};

test('a year’s price, then and in dollars of the last full year', () => {
  assert.deepEqual(priceIn(file, 'oil', 1974), { then: 11, now: 70.4 });
  assert.equal(priceIn(file, 'oil', 1864).now, (8 * 320) / 15);
  assert.deepEqual(priceIn(file, 'oil', 2025), { then: 69.05, now: 69.05 });
  assert.deepEqual(priceIn(file, 'gasEurope', 1960), { then: 0.4, now: (0.4 * 320) / 100 });
});

test('a year without a price has none', () => {
  assert.equal(priceIn(file, 'oil', 1846), null);
  assert.equal(priceIn(file, 'oil', 1859).then, 16);
  assert.equal(priceIn(file, 'gasUs', 1959), null);
  assert.equal(priceIn(file, 'gasJapan', 1976), null);
  assert.equal(priceIn(file, 'oil', 2027), null);
});

test('the oil graph starts in 1861: two years that sold hardly any oil would flatten the rest', () => {
  const rows = oilRows(file);
  assert.deepEqual(rows[0], { y: 1861, usThen: 0.49, usNow: (0.49 * 320) / 100 });
  assert.deepEqual(Object.keys(rows.find((r) => r.y === 1959)), ['y', 'usThen', 'usNow']);
  assert.deepEqual(Object.keys(rows.find((r) => r.y === 1960)), ['y', 'brentThen', 'brentNow']);
  assert.equal(rows.at(-1).y, 2026);
});

test('the gas graph starts in 1960; Japan joins later', () => {
  assert.deepEqual(gasRows(file, false)[0], { y: 1960, us: 0.14, europe: 0.4 });
  assert.equal(gasRows(file, true)[0].us, (0.14 * 320) / 100);
  assert.equal(gasRows(file, false).find((r) => r.y === 1977).japan, 2.1);
});

test('the running year is "so far"', () => {
  assert.equal(yearText(file, 2008), '2008');
  assert.equal(yearText(file, 2026), '2026 so far');
  assert.equal(yearText({ ...file, months: 12 }, 2026), '2026');
});

test('dollars: cents only where they matter', () => {
  assert.deepEqual([145.98, 97.63, 19.99, 2.9, 0.14, 0].map(usd), ['$146', '$98', '$19.99', '$2.90', '$0.14', '$0.00']);
  assert.deepEqual([93.05, 2.7, -36.98, 10.975].map(usdExact), ['$93.05', '$2.70', '−$36.98', '$10.98']);
});

const NOW = Date.parse('2026-12-26T12:00:00Z');
const live = {
  generatedAt: '2026-12-26T05:23:00Z',
  daily: {
    brent: [['2025-11-17', 63], ['2025-12-19', 60], ['2025-12-23', 62], ['2026-04-20', 90], ['2026-12-22', 93.05]],
    wti: [['2025-12-22', 58], ['2026-04-20', -36.98], ['2026-12-21', 86.64]],
    us: [['2026-12-22', 2.7]],
  },
  monthly: { us: [['2025-11', 3.8], ['2026-11', 2.94]], europe: [['2025-11', 10.4], ['2026-11', 28.37]], japan: [['2026-11', 16.66]] },
};

test('the newest price, and the one a year before it', () => {
  assert.deepEqual(latest(live.daily.brent), { date: '2026-12-22', value: 93.05 });
  assert.deepEqual(yearBefore(live.daily.brent), { date: '2025-12-23', value: 62 });
  assert.deepEqual(yearBefore(live.monthly.europe), { date: '2025-11', value: 10.4 });
  assert.equal(yearBefore(live.monthly.japan), null);
  // the nearest day is more than a week off
  assert.equal(yearBefore([['2025-12-01', 1], ['2026-12-22', 2]]), null);
  assert.equal(latest([]), null);
});

test('how two prices compare, in words', () => {
  assert.equal(changeText(93, 62), '50 % more than a year before');
  assert.equal(changeText(31, 62), '50 % less than a year before');
  assert.equal(changeText(62.1, 62), 'about the same as a year before');
  assert.equal(changeText(5, 0), null);
  assert.equal(changeText(5, -3), null);
});

test('dates say the year when it is not this one', () => {
  assert.deepEqual(['2026-12-22', '2026-11'].map((d) => dateText(d, NOW)), ['22 Dec', 'Nov']);
  assert.deepEqual(['2026-12-22', '2026-11'].map((d) => dateText(d, Date.parse('2027-01-05'))), ['22 Dec 2026', 'Nov 2026']);
});

test('days of both oils on one line of time, one year back; a price below zero is a price', () => {
  const rows = dayRows(live);
  assert.deepEqual(rows.map((r) => r.date), ['2025-12-22', '2025-12-23', '2026-04-20', '2026-12-21', '2026-12-22']);
  assert.deepEqual(rows[2], { t: Date.parse('2026-04-20'), date: '2026-04-20', brent: 90, wti: -36.98 });
  assert.equal('wti' in rows[4], false);
});

test('the price row follows the fuel switch', () => {
  const names = (fuel, l = live) => rowPrices(l, fuel).map((p) => `${p.name} ${p.value} ${p.date}`);
  assert.deepEqual(names('oil'), ['Brent 93.05 2026-12-22']);
  assert.deepEqual(names('gas'), ['US gas 2.7 2026-12-22', 'Europe 28.37 2026-11']);
  assert.deepEqual(names('total'), ['Brent 93.05 2026-12-22', 'US gas 2.7 2026-12-22']);
  // without the daily price of US gas, the monthly one; without any, nothing
  assert.deepEqual(names('total', { ...live, daily: { brent: [], wti: [], us: [] } }), ['US gas 2.94 2026-11']);
});

test('prices are old when the newest day is more than 14 days ago', () => {
  assert.equal(notUpToDate(live, Date.parse('2027-01-05T23:00:00Z')), false);
  assert.equal(notUpToDate(live, Date.parse('2027-01-06T01:00:00Z')), true);
  assert.equal(notUpToDate({ ...live, daily: { brent: [], wti: [], us: [] } }, NOW), true);
});

test('the dollar axis has round steps from 0', () => {
  assert.deepEqual(dollarTicks([1, 166, 157]), [0, 50, 100, 150, 200]);
  assert.deepEqual(dollarTicks([44.4]), [0, 10, 20, 30, 40, 50]);
  assert.deepEqual(dollarTicks([18.4, 3]), [0, 5, 10, 15, 20]);
  assert.deepEqual(dollarTicks([]), [0, 1]);
});

test('gas in three markets, month by month over a year, with gaps left open', () => {
  const monthly = { us: [['2025-09', 9], ['2025-10', 3.2], ['2026-10', 2.96]], europe: [['2025-10', 10.89], ['2026-10', 28.5]], japan: [['2025-10', 11.1]] };
  assert.deepEqual(gasMonths({ ...live, monthly }), [
    { t: Date.UTC(2025, 9, 1), date: '2025-10', us: 3.2, europe: 10.89, japan: 11.1 },
    { t: Date.UTC(2026, 9, 1), date: '2026-10', us: 2.96, europe: 28.5 },
  ]);
  assert.deepEqual(gasMonths({ ...live, monthly: { us: [], europe: [], japan: [] } }), []);
});
