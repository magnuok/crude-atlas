import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildYearly, checked, livePriceProblems, mergeLive, monthlyFileUrl, parseFred, parsePinkSheet } from './pricesCore.mjs';

const data = (name) => JSON.parse(readFileSync(new URL(`./data/${name}.json`, import.meta.url), 'utf8'));
const near = (a, b, within, msg) => assert.ok(Math.abs(a - b) <= within, `${msg ?? ''} ${a} is not ${b} ± ${within}`);

// ---- reading the files ----------------------------------------------------------------------

test('FRED: days without a price are left out', () => {
  assert.deepEqual(parseFred('observation_date,DCOILWTICO\n2020-04-20,-36.98\n2020-04-21,8.91\n2020-04-22,.\n2020-04-23,\n'), [['2020-04-20', -36.98], ['2020-04-21', 8.91]]);
  assert.throws(() => parseFred('<!DOCTYPE html><title>Not found</title>'), /FRED/);
});

const HEAD = ['', 'Crude oil, average', 'Crude oil, Brent', 'Coal, Australian', 'Natural gas, US', 'Natural gas, Europe', 'Liquefied natural gas, Japan'];
const UNITS = ['', '($/bbl)', '($/bbl)', '($/mt)', '($/mmbtu)', '($/mmbtu)', '($/mmbtu)'];

test('the World Bank’s sheet: columns by name, not by place; only oil and gas', () => {
  const rows = [['World Bank Commodity Price Data'], [], HEAD, UNITS, ['1960M01', 1.63, 1.63, '…', 0.14, 0.4048, '…'], ['1960M02', 1.63, 1.7, 5, 0.14, 0.4, '..']];
  const p = parsePinkSheet(rows);
  assert.deepEqual(Object.keys(p), ['brent', 'us', 'europe', 'japan']);
  assert.deepEqual(p.brent, [['1960-01', 1.63], ['1960-02', 1.7]]);
  assert.deepEqual(p.japan, []);
  const swap = (r) => [r[0], r[2], r[1], ...r.slice(3)];
  assert.deepEqual(parsePinkSheet(rows.map((r) => (r.length > 2 ? swap(r) : r))).brent, p.brent);
  // names carry marks for footnotes in some editions
  assert.deepEqual(parsePinkSheet(rows.map((r) => (r === HEAD ? r.map((c) => (c ? `${c} **` : c)) : r))).brent, p.brent);
});

test('the World Bank’s sheet: a column that is gone, or in another unit, is an error', () => {
  const row = ['1960M01', 1, 1, 1, 1, 1, 1];
  assert.throws(() => parsePinkSheet([HEAD.filter((c) => !/Europe/.test(c)), UNITS, row]), /Natural gas, Europe/);
  assert.throws(() => parsePinkSheet([HEAD, UNITS.map((u) => u.replace('mmbtu', 'mwh')), row]), /mwh/);
});

test('the address of the monthly file is read from the World Bank’s page: it changes every year', () => {
  const url = 'https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Historical-Data-Monthly.xlsx';
  assert.equal(monthlyFileUrl(`<a href="https://thedocs.worldbank.org/x/CMO-Historical-Data-Annual.xlsx">Annual</a> <a href="${url}">Monthly</a>`), url);
  assert.throws(() => monthlyFileUrl('<html></html>'), /World Bank/);
});

test('a price that cannot be right is an error, one below zero is not', () => {
  const day = [['2020-04-20', -36.98]];
  assert.equal(checked('wti', day, [-100, 500]), day);
  assert.throws(() => checked('wti', [], [-100, 500]), /wti: no prices/);
  assert.throws(() => checked('wti', [['2020-04-20', NaN]], [-100, 500]), /2020-04-20/);
  assert.throws(() => checked('wti', [['2020-04-20', 9305]], [-100, 500]), /9305/);
});

// ---- the yearly file ------------------------------------------------------------------------

/** twelve months of the same value */
const year = (y, v, months = 12) => Array.from({ length: months }, (_, i) => [`${y}-${String(i + 1).padStart(2, '0')}`, v]);
const cpiDays = (points) => points.map(([m, v]) => [`${m}-01`, v]);
const input = (extra = {}) => ({
  usOil: data('us-oil-price'),
  cpiOld: data('us-cpi-before-1913'),
  // the yearly averages of the Bureau of Labor Statistics
  cpi: cpiDays([...year(1913, 9.883), ...year(1931, 15.208), ...year(1959, 29.15), ...year(1960, 29.585), ...year(1974, 49.317), ...year(1980, 82.383), ...year(2008, 215.303), ...year(2020, 258.811), ...year(2025, 321.9), ...year(2026, 331, 11)]),
  pink: {
    brent: [...year(1960, 1.6), ...year(1974, 10.98), ...year(1980, 37.9), ...year(2008, 97.63), ...year(2020, 42.3), ...year(2025, 69.05), ...year(2026, 90, 11)],
    us: [...year(1960, 0.14), ...year(2025, 3.5), ...year(2026, 3.2, 11)], europe: year(1960, 0.4), japan: year(2025, 12),
  },
  ...extra,
});
const real = (f, list, y) => (list[y - f.from] * f.cpi[f.baseYear - f.from]) / f.cpi[y - f.from];

test('the known years, in 2025 dollars', () => {
  const f = buildYearly(input());
  assert.equal(f.baseYear, 2025);
  near(real(f, f.oil.us, 1864), 166, 2, '1864');
  near(real(f, f.oil.us, 1931), 13.8, 0.2, '1931');
  near(real(f, f.oil.us, 1959), 32, 0.2, '1959');
  near(real(f, f.oil.brent, 1974), 71.7, 0.3, '1974');
  near(real(f, f.oil.brent, 1980), 148.1, 0.3, '1980');
  near(real(f, f.oil.brent, 2008), 146, 0.3, '2008');
  near(real(f, f.oil.brent, 2020), 52.6, 0.2, '2020');
  assert.equal(f.oil.brent[2025 - f.from], 69.05);
});

test('the US price until 1959, Brent from 1960, and never both', () => {
  const f = buildYearly(input());
  assert.equal(f.from, 1859);
  assert.equal(f.oil.us[0], 16);
  assert.deepEqual([f.oil.us[1959 - 1859], f.oil.us[1960 - 1859]], [2.9, null]);
  assert.deepEqual([f.oil.brent[1959 - 1859], f.oil.brent[1960 - 1859]], [null, 1.6]);
  const n = f.to - f.from + 1;
  for (const list of [f.cpi, f.oil.us, f.oil.brent, f.gas.us, f.gas.europe, f.gas.japan]) assert.equal(list.length, n);
  assert.equal(f.gas.japan[1960 - 1859], null);
});

test('inflation before 1913 is scaled to meet the official index in 1913', () => {
  const f = buildYearly(input());
  near(f.cpi[1912 - 1859], (9.883 * 29) / 29.7, 0.001);
  near(f.cpi[1913 - 1859], 9.883, 0.001);
});

test('a running year is told apart, with dollars of the last full one', () => {
  const f = buildYearly(input());
  assert.deepEqual([f.to, f.months, f.baseYear], [2026, 11, 2025]);
  assert.equal(f.cpi.at(-1), 331);
});

test('January: twelve months of prices, December’s inflation not out yet', () => {
  const i = input();
  const f = buildYearly({ ...i, pink: { ...i.pink, brent: [...i.pink.brent, ['2026-12', 95]] } });
  assert.deepEqual([f.to, f.months, f.baseYear], [2026, 12, 2025]);
});

test('February: a new year without any inflation figure takes the last one known', () => {
  const i = input();
  const f = buildYearly({ ...i, cpi: [...i.cpi.slice(0, -1), ['2026-11-01', 336], ['2026-12-01', 337]], pink: { ...i.pink, brent: [...i.pink.brent, ['2026-12', 95], ['2027-01', 96]] } });
  assert.deepEqual([f.to, f.months, f.baseYear], [2027, 1, 2026]);
  assert.equal(f.cpi.at(-1), 337);
});

test('a price without an inflation figure in between is an error, not a guess', () => {
  const i = input();
  assert.throws(() => buildYearly({ ...i, cpi: i.cpi.filter(([d]) => !d.startsWith('1974')) }), /1974/);
});

// ---- the last year, day by day --------------------------------------------------------------

const NOW = Date.parse('2026-12-26T06:00:00Z');
/** `n` days ending on `last` */
const days = (last, n, v = 90) => Array.from({ length: n }, (_, i) => [new Date(Date.parse(last) - (n - 1 - i) * 864e5).toISOString().slice(0, 10), v]);
const fresh = (extra = {}) => ({
  daily: { brent: days('2026-12-22', 500), wti: days('2026-12-22', 500, 86), us: days('2026-12-22', 500, 2.7), ...extra.daily },
  monthly: { us: year(2026, 2.94, 11), europe: [...year(2025, 11), ...year(2026, 28, 11)], japan: year(2026, 16.66, 11), ...extra.monthly },
});

test('live prices: some 13 months of days and 14 months are kept', () => {
  const { file, problems } = mergeLive(null, fresh(), NOW);
  assert.deepEqual(problems, []);
  assert.equal(file.generatedAt, '2026-12-26T06:00:00.000Z');
  assert.equal(file.daily.brent.length, 401);
  assert.deepEqual(file.daily.brent.at(-1), ['2026-12-22', 90]);
  assert.equal(file.monthly.europe.length, 14);
  assert.deepEqual(file.monthly.europe.at(-1), ['2026-11', 28]);
});

test('live prices: a source that fails keeps its last prices, the others move on', () => {
  const before = mergeLive(null, fresh(), NOW - 7 * 864e5).file;
  const { file, problems } = mergeLive(before, fresh({ daily: { brent: new Error('HTTP 503'), wti: days('2026-12-25', 500, 88) } }), NOW);
  assert.deepEqual(file.daily.brent, before.daily.brent);
  assert.deepEqual(file.daily.wti.at(-1), ['2026-12-25', 88]);
  assert.deepEqual(problems, ['daily brent: HTTP 503']);
});

test('live prices: older ones never replace newer ones', () => {
  const before = mergeLive(null, fresh(), NOW).file;
  const { file, problems } = mergeLive(before, fresh({ monthly: { europe: year(2025, 11) } }), NOW);
  assert.deepEqual(file.monthly.europe, before.monthly.europe);
  assert.match(problems[0], /monthly europe.*2025-12.*2026-11/);
});

test('live prices: one that never came is empty; none at all is an error', () => {
  const { file } = mergeLive(null, fresh({ daily: { wti: new Error('x') } }), NOW);
  assert.deepEqual(file.daily.wti, []);
  const gone = new Error('offline');
  assert.throws(() => mergeLive(null, { daily: { brent: gone, wti: gone, us: gone }, monthly: { us: gone, europe: gone, japan: gone } }, NOW), /offline/);
});

test('live prices: old ones are a problem – after 14 days, after 70 for monthly ones', () => {
  const { file } = mergeLive(null, fresh(), NOW);
  const at = (d) => livePriceProblems(file, Date.parse(`${d}T12:00:00Z`));
  assert.deepEqual(at('2027-01-05'), []);
  assert.equal(at('2027-01-06').length, 3); // 15 days after 22 December
  const monthly = (d) => at(d).filter((p) => p.startsWith('monthly'));
  assert.deepEqual(monthly('2027-02-08'), []); // 70 days after the end of November
  assert.equal(monthly('2027-02-09').length, 3);
});
