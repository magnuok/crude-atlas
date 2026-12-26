/**
 * Reading and checking oil and gas prices, for scripts/fetch-prices.mjs (yearly, prices.json) and
 * scripts/fetch-live-prices.mjs (the last year day by day, live/prices.json). Tested in prices.test.mjs.
 * Oil in $ per barrel, gas in $ per million Btu.
 */
import { parseCsv, round } from './lib.mjs';

/** What a price can be: outside it the file has been read wrongly. Oil has been sold below zero (WTI, 20 April 2020). */
export const RANGE = { oil: [-100, 500], gas: [-20, 300], cpi: [5, 2000] };

/** The latest prices are marked as old after so many days: daily ones come in weekly batches, monthly ones once a month. */
export const DAILY_OLD_DAYS = 14, MONTHLY_OLD_DAYS = 70;

export const FRED_URL = (id, from) => `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}${from ? `&cosd=${from}` : ''}`;
export const WORLD_BANK_PAGE = 'https://www.worldbank.org/en/research/commodity-markets';

/**
 * A series of the Federal Reserve Bank of St. Louis → [day, value][]; days without a value ("." or empty) are left out.
 * @param {string} csv @returns {[string, number][]}
 */
export function parseFred(csv) {
  const [head, ...rows] = parseCsv(csv);
  if (head?.[0]?.trim() !== 'observation_date') throw new Error('not a FRED file (no observation_date column)');
  return rows.filter((r) => r[1]?.trim() && r[1].trim() !== '.').map((r) => [r[0], Number(r[1])]);
}

const PINK = { brent: ['Crude oil, Brent', 'bbl'], us: ['Natural gas, US', 'mmbtu'], europe: ['Natural gas, Europe', 'mmbtu'], japan: ['Liquefied natural gas, Japan', 'mmbtu'] };

/** The sheet "Monthly Prices" of the World Bank's file → [month, value][] of oil and gas; everything else in it is left out. */
export function parsePinkSheet(rows) {
  const text = (c) => String(c ?? '').trim().toLowerCase();
  const at = rows.findIndex((r) => r.some((c) => text(c).startsWith('crude oil, brent')));
  if (at < 0) throw new Error('World Bank: no column "Crude oil, Brent" – layout changed?');
  const months = rows.slice(at + 1).filter((r) => /^\d{4}M\d\d$/.test(String(r[0] ?? '').trim()));
  return Object.fromEntries(Object.entries(PINK).map(([id, [name, unit]]) => {
    const col = rows[at].findIndex((c) => text(c).startsWith(name.toLowerCase()));
    if (col < 0) throw new Error(`World Bank: no column "${name}" – layout changed?`);
    if (!text(rows[at + 1]?.[col]).includes(unit)) throw new Error(`World Bank: ${name} is in ${rows[at + 1]?.[col]}, not in $/${unit}`);
    return [id, months.filter((r) => typeof r[col] === 'number').map((r) => [r[0].trim().replace('M', '-'), r[col]])];
  }));
}

/** Where the World Bank keeps the monthly file this year, from its page about commodity prices. */
export function monthlyFileUrl(html) {
  const url = html.match(/https:\/\/thedocs\.worldbank\.org\/[^"'\s<>]+\/CMO-Historical-Data-Monthly\.xlsx/)?.[0];
  if (!url) throw new Error(`World Bank: no link to the monthly prices on ${WORLD_BANK_PAGE}`);
  return url;
}

/**
 * `points` when they are all prices that can be; else an error that says which is not.
 * @param {string} name @param {[string, number][]} points @param {number[]} range
 */
export function checked(name, points, [min, max]) {
  if (!points.length) throw new Error(`${name}: no prices`);
  const bad = points.find(([, v]) => !(v >= min && v <= max));
  if (bad) throw new Error(`${name}: ${bad[1]} on ${bad[0]} is outside ${min} … ${max}`);
  return points;
}

/** [day or month, value][] → year → { mean, months } */
function byYear(points) {
  const sums = new Map();
  for (const [when, v] of points) {
    const y = Number(when.slice(0, 4)), s = sums.get(y) ?? { sum: 0, months: 0, last: '' };
    sums.set(y, { sum: s.sum + v, months: s.months + 1, last: when.slice(5, 7) });
  }
  return new Map([...sums].map(([y, s]) => [y, { mean: s.sum / s.months, months: s.months, last: s.last }]));
}

/**
 * One price a year from 1859: oil as the US price until 1959 and Brent from 1960, gas in three markets, and the US
 * consumer price index to compare years with. `baseYear` is the last year with prices and inflation up to December;
 * the years after it are still running (`months` of the last one are in).
 */
export function buildYearly({ usOil, cpiOld, cpi, pink }) {
  const brent = byYear(pink.brent), index = byYear(cpi);
  const from = usOil.from, to = Math.max(...brent.keys());
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const baseYear = years.filter((y) => brent.get(y)?.last === '12' && index.get(y)?.last === '12').at(-1);
  const scale = index.get(1913).mean / cpiOld.values[1913 - cpiOld.from];
  const series = (m) => years.map((y) => (m.has(y) ? round(m.get(y).mean, 3) : null));
  const oil = { us: years.map((y) => (y < 1960 ? usOil.values[y - usOil.from] ?? null : null)), brent: series(brent) };
  const gas = { us: series(byYear(pink.us)), europe: series(byYear(pink.europe)), japan: series(byYear(pink.japan)) };
  const cpiOf = (y) => (y < 1913 ? cpiOld.values[y - cpiOld.from] * scale : index.get(y)?.mean ?? (y > baseYear ? cpi.at(-1)[1] : null));
  const out = { from, to, baseYear, months: brent.get(to).months, cpi: years.map((y) => round(cpiOf(y), 4)), oil, gas };
  const gap = years.find((y, i) => out.cpi[i] == null && [oil.brent, ...Object.values(gas)].some((s) => s[i] != null));
  if (gap) throw new Error(`no inflation figure for ${gap}`);
  return out;
}

const KEEP = { daily: { days: 400 }, monthly: { rows: 14 } };
const newest = (points) => points?.at(-1)?.[0] ?? '';

/**
 * The live file from what was fetched now (`fresh`: per kind and series the points, or the Error) and the file before
 * it: what failed, or came older than what is there, keeps its last prices. `problems` says what that was.
 */
export function mergeLive(prev, fresh, now) {
  const problems = [], errors = [];
  const file = { generatedAt: new Date(now).toISOString() };
  for (const [kind, series] of Object.entries(fresh)) {
    file[kind] = {};
    for (const [id, got] of Object.entries(series)) {
      const had = prev?.[kind]?.[id] ?? [];
      file[kind][id] = had;
      if (got instanceof Error) {
        errors.push(got);
        problems.push(`${kind} ${id}: ${got.message}`);
      } else if (newest(got) < newest(had)) problems.push(`${kind} ${id}: ends ${newest(got)}, before the ${newest(had)} there already`);
      else {
        const since = kind === 'daily' ? new Date(Date.parse(newest(got)) - KEEP.daily.days * 864e5).toISOString().slice(0, 10) : '';
        file[kind][id] = kind === 'daily' ? got.filter(([d]) => d >= since) : got.slice(-KEEP.monthly.rows);
      }
    }
  }
  if (![file.daily, file.monthly].some((s) => Object.values(s).some((p) => p.length))) throw new Error(`no prices at all: ${errors[0]?.message}`);
  return { file, problems };
}

/** What in the live file has not moved for too long: its source has stopped, or moved. */
export function livePriceProblems(file, now) {
  const out = [];
  for (const [kind, limit] of Object.entries({ daily: DAILY_OLD_DAYS, monthly: MONTHLY_OLD_DAYS })) {
    for (const [id, points] of Object.entries(file[kind])) {
      const last = newest(points);
      if (!last) continue;
      // a month counts from its last day
      const end = kind === 'daily' ? Date.parse(last) : Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)), 0);
      const age = Math.floor((now - end) / 864e5);
      if (age > limit) out.push(`${kind} ${id}: the newest price is from ${last}, ${age} days ago`);
    }
  }
  return out;
}
