/**
 * Oil and gas prices as the app shows them: one a year from prices.json (History), the last year day by day from
 * live/prices.json (Countries & trade). Oil in $ per barrel, gas in $ per million Btu. Tests in scripts/pricesApp.test.mjs.
 */
import type { LivePrices, PricePoint, PricesFile, WorldFuel } from '../types';

export type PriceSeries = 'oil' | 'gasUs' | 'gasEurope' | 'gasJapan';

/** The first years in the graphs: oil in 1859 and 1860 ($16 and $9.59, hardly any was sold) would flatten all that follows. */
export const OIL_GRAPH_FROM = 1861, GAS_FROM = 1960;
/** From this year on the oil price is Brent, before it the US price: two different oils. */
export const BRENT_FROM = 1960;

const DAY = 864e5;
const OLD_DAYS = 14;

/** `v` of `year` in dollars of the last full year */
const real = (f: PricesFile, v: number, year: number) => (year === f.baseYear ? v : (v * f.cpi[f.baseYear - f.from]) / f.cpi[year - f.from]);

/** A year's average price: `then` in dollars of that year, `now` with inflation taken out. null: no price for it. */
export function priceIn(f: PricesFile, series: PriceSeries, year: number): { then: number; now: number } | null {
  const i = year - f.from;
  const v = series === 'oil' ? f.oil.us[i] ?? f.oil.brent[i] : series === 'gasUs' ? f.gas.us[i] : series === 'gasEurope' ? f.gas.europe[i] : f.gas.japan[i];
  return v == null ? null : { then: v, now: real(f, v, year) };
}

export interface OilRow { y: number; usThen?: number; usNow?: number; brentThen?: number; brentNow?: number }
/** The oil graph: the US price and Brent as lines of their own. */
export function oilRows(f: PricesFile): OilRow[] {
  const rows: OilRow[] = [];
  for (let y = OIL_GRAPH_FROM; y <= f.to; y++) {
    const p = priceIn(f, 'oil', y);
    rows.push(!p ? { y } : y < BRENT_FROM ? { y, usThen: p.then, usNow: p.now } : { y, brentThen: p.then, brentNow: p.now });
  }
  return rows;
}

export interface GasRow { y: number; us?: number; europe?: number; japan?: number }
export function gasRows(f: PricesFile, inflationOut: boolean): GasRow[] {
  const rows: GasRow[] = [];
  for (let y = GAS_FROM; y <= f.to; y++) {
    const row: GasRow = { y };
    for (const [key, series] of [['us', 'gasUs'], ['europe', 'gasEurope'], ['japan', 'gasJapan']] as const) {
      const p = priceIn(f, series, y);
      if (p) row[key] = inflationOut ? p.now : p.then;
    }
    rows.push(row);
  }
  return rows;
}

/** "2008"; "2026 so far" while months of it are missing. */
export const yearText = (f: PricesFile, year: number): string => (year === f.to && f.months < 12 ? `${year} so far` : String(year));

/** "$93.05", "−$36.98" */
export const usdExact = (v: number): string => `${v < 0 ? '−' : ''}$${(Math.round(Math.abs(v) * 100 + 1e-6) / 100).toFixed(2)}`;
/** A year's average: "$146", "$2.90". */
export const usd = (v: number): string => (v >= 20 ? `$${Math.round(v)}` : usdExact(v));

/** The dollar axis: from 0 in round steps, at most five, to just over the highest of `values`. */
export function dollarTicks(values: number[]): number[] {
  const max = Math.max(...values, 1);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => max / s <= 5) ?? Math.ceil(max / 5);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export interface DatedPrice { date: string; value: number }
const dated = (p: PricePoint | undefined): DatedPrice | null => (p ? { date: p[0], value: p[1] } : null);
export const latest = (points: PricePoint[]): DatedPrice | null => dated(points.at(-1));

/** The price a year before the newest one: of the same month, or of the nearest day at most a week off. */
export function yearBefore(points: PricePoint[]): DatedPrice | null {
  const last = latest(points);
  if (!last) return null;
  const then = `${Number(last.date.slice(0, 4)) - 1}${last.date.slice(4)}`;
  if (then.length === 7) return dated(points.find(([d]) => d === then));
  const off = (d: string) => Math.abs(Date.parse(d) - Date.parse(then)) / DAY;
  const near = points.reduce<PricePoint | undefined>((best, p) => (!best || off(p[0]) < off(best[0]) ? p : best), undefined);
  return near && off(near[0]) <= 7 ? dated(near) : null;
}

/** null when a share says nothing: the price before was zero or less. */
export function changeText(now: number, before: number): string | null {
  if (before <= 0) return null;
  const share = Math.round((now / before - 1) * 100);
  return share === 0 ? 'about the same as a year before' : `${Math.abs(share)} % ${share > 0 ? 'more' : 'less'} than a year before`;
}

/** "22 Dec", "Nov"; with the year when it is not the one of `now`. */
export function dateText(date: string, now = Date.now()): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString('en-GB', {
    timeZone: 'UTC', month: 'short', ...(d ? { day: 'numeric' } : {}), ...(y === new Date(now).getUTCFullYear() ? {} : { year: 'numeric' }),
  });
}

export interface DayRow { t: number; date: string; brent?: number; wti?: number }
/** Brent and WTI over the last twelve months, on one line of time. */
export function dayRows(live: LivePrices): DayRow[] {
  const end = [latest(live.daily.brent)?.date, latest(live.daily.wti)?.date].filter((d) => d != null).sort().at(-1);
  if (!end) return [];
  const from = `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`;
  const rows = new Map<string, DayRow>();
  for (const id of ['brent', 'wti'] as const) {
    for (const [date, v] of live.daily[id]) {
      if (date < from) continue;
      rows.set(date, { ...(rows.get(date) ?? { t: Date.parse(date), date }), [id]: v });
    }
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

export interface GasMonth { t: number; date: string; us?: number; europe?: number; japan?: number }
/** Gas in the three markets, month by month, from the newest month back to the same one a year before. */
export function gasMonths(live: LivePrices): GasMonth[] {
  const markets = ['us', 'europe', 'japan'] as const;
  const end = markets.map((m) => latest(live.monthly[m])?.date).filter((d) => d != null).sort().at(-1);
  if (!end) return [];
  const from = `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`;
  const rows = new Map<string, GasMonth>();
  for (const m of markets) {
    for (const [date, v] of live.monthly[m]) {
      if (date >= from) rows.set(date, { ...(rows.get(date) ?? { t: Date.parse(`${date}-01`), date }), [m]: v });
    }
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

/** US gas: the day's price, or the month's while there is none. */
export const usGas = (live: LivePrices): DatedPrice | null => latest(live.daily.us) ?? latest(live.monthly.us);

/** What the row in Countries & trade says for the fuel chosen there. */
export function rowPrices(live: LivePrices, fuel: WorldFuel): (DatedPrice & { name: string })[] {
  const brent = { name: 'Brent', p: latest(live.daily.brent) }, us = { name: 'US gas', p: usGas(live) }, europe = { name: 'Europe', p: latest(live.monthly.europe) };
  return (fuel === 'oil' ? [brent] : fuel === 'gas' ? [us, europe] : [brent, us]).flatMap(({ name, p }) => (p ? [{ name, ...p }] : []));
}

/** The daily prices have stood still for too long to be called the latest. */
export function notUpToDate(live: LivePrices, now = Date.now()): boolean {
  const last = Object.values(live.daily).map((p) => latest(p)?.date ?? '').sort().at(-1);
  return !last || Math.floor((now - Date.parse(last)) / DAY) > OLD_DAYS;
}
