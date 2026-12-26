/**
 * Insights: the takeaways the published data holds right now (docs/superpowers/specs/2026-12-26-insights-design.md).
 * Every rule looks at the figures the other pages show and gives a sentence only when it holds, so none can go stale. A
 * sentence is in the past tense and names its period. No page and no map here: tests in scripts/insights.test.mjs.
 */
import { capital, named, regionOf, shareHeadline, toMtoe, topPair, tradeArcs, tradeYears, type TradeGroup } from './tradeCore.ts';
import { countryValue } from './energy.ts';
import { rankProducers, seriesValue, twhToBcm, twhToMbd, worldValue, type RankedProducer } from './history.ts';
import { burningRows, burningSum, latestBurning, mt } from './countryEmissions.ts';
import { dateText, dayRows, gasMonths, latest, usdExact, yearBefore } from './pricesCore.ts';
import { fmt, pct } from './format.ts';
import type { CountriesFile, CountryEmissionsFile, CountryEnergy, HistoryEvent, HistoryFile, LivePrices, TradeFile, WorldFuel } from '../types';

export type InsightTopic = 'production' | 'trade' | 'prices' | 'companies' | 'emissions';
export const TOPICS: { id: InsightTopic; title: string }[] = [
  { id: 'production', title: 'Production' },
  { id: 'trade', title: 'Trade' },
  { id: 'prices', title: 'Prices' },
  { id: 'companies', title: 'Companies' },
  { id: 'emissions', title: 'Emissions' },
];

/** What a mark is about; the page gives it its colour. */
export type InsightHue = 'oil' | 'gas' | 'both' | 'co2' | 'us' | 'europe';
export interface InsightBar { name: string; value: number; text: string; /** the row the sentence is about, among others */ on?: boolean }
export type InsightChart =
  | { kind: 'bars'; caption: string; hue: InsightHue; rows: InsightBar[] }
  | { kind: 'lines'; caption: string; /** `t` is a year, or a day (ms) */ time: 'year' | 'day'; lines: { key: string; name: string; hue: InsightHue }[]; rows: ({ t: number } & Record<string, number | null>)[]; text: (v: number) => string };

/** The page with the figures behind a sentence. */
export type InsightLink =
  | { to: 'history'; year: number; fuel: WorldFuel }
  | { to: 'trade'; fuel: WorldFuel; country?: string }
  | { to: 'explore' | 'prices' | 'companies' }
  | { to: 'report'; country: string; tab: 'overview' | 'emissions' };

export interface Insight {
  id: string;
  topic: InsightTopic;
  title: string;
  period: string;
  chart: InsightChart;
  see: InsightLink;
  /** an event of History that is the background to it */
  background?: HistoryEvent;
  /** an event after its period that may have changed the picture */
  since?: HistoryEvent;
}

/** The files it is taken from; null: not loaded, or not published. */
export interface InsightData {
  history: HistoryFile | null;
  trade: TradeFile | null;
  live: LivePrices | null;
  countries: CountriesFile | null;
  emissions: CountryEmissionsFile | null;
  /** the companies of the place, with their equity production in it */
  companies: { name: string; equity: number }[] | null;
}

const YEARS = 10;
/** Smaller changes and producers make no sentence. */
const LEAST = { shareChange: 0.02, topThree: 0.35, pair: 0.1, lng: 0.15, change: 0.1, latest: 0.02, countryLatest: 0.05, brent: 0.1, gasRatio: 1.5, ofWorld: 0.005, rank: 10, rankShare: 0.01, belowPeak: 0.7, peakAge: 5, emitter: 0.01 };
const FUELS = ['oil', 'gas'] as const;
const FUEL_WORDS: Record<WorldFuel, string> = { oil: 'oil', gas: 'gas', total: 'oil and gas' };

const of = (name: string) => `${named(name)}${/s$/.test(name) ? '’' : '’s'}`;
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const volume = (fuel: TradeGroup) => (twh: number) => {
  const v = fuel === 'oil' ? twhToMbd(twh) : twhToBcm(twh);
  return `${fmt(v, v < 10 ? 1 : 0)} ${fuel === 'oil' ? 'Mb/d' : 'bcm'}`;
};
const kbd = (v: number) => (v >= 1000 ? `${fmt(v / 1000, 1)} Mb/d` : `${fmt(v, 0)} kb/d`);
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** "3 times", "almost 10 times", "more than 2 times" */
export function timesText(r: number): string {
  const n = Math.round(r);
  return `${Math.abs(r - n) < 0.1 ? '' : r < n ? 'almost ' : 'more than '}${n} times`;
}
/** "rose by 12 %", "fell by 40 %"; from three times as much on: "grew to more than 3 times as much" */
const changed = (now: number, before: number) => (now / before >= 3 ? `grew to ${timesText(now / before)} as much` : `${now > before ? 'rose' : 'fell'} by ${pct(Math.abs(now / before - 1))}`);

interface Rule {
  insight: Omit<Insight, 'background' | 'since'>;
  /** the last year its figures are from */
  end: number;
  /** what it says, as HistoryEvent.explains has it */
  what?: string;
  /** the trade regions it is about; left out: the world */
  regions?: (string | null)[];
}

function withEvents({ insight, end, what, regions }: Rule, events: HistoryEvent[]): Insight {
  const background = what ? events.filter((e) => e.explains?.what.includes(what) && end >= e.year && end <= e.explains.until).at(-1) : undefined;
  const where = (e: HistoryEvent) => (insight.topic === 'production' || insight.topic === 'trade' ? e.shifts?.[insight.topic] : undefined);
  const since = events.filter((e) => e.year > end && where(e) && (!regions || regions.some((r) => r && where(e)!.includes(r)))).at(-1);
  return { ...insight, ...(background ? { background } : {}), ...(since ? { since } : {}) };
}

/** A fuel's production over the years, one line. */
function yearLine(fuel: TradeGroup, name: string, value: (year: number) => number | null, from: number, to: number): InsightChart {
  return {
    kind: 'lines', time: 'year', caption: `${capital(fuel)} production, ${name}`, lines: [{ key: 'v', name: capital(fuel), hue: fuel }],
    rows: Array.from({ length: to - from + 1 }, (_, i) => ({ t: from + i, v: value(from + i) })), text: volume(fuel),
  };
}
const producerBars = (rows: RankedProducer[], on: (r: RankedProducer) => boolean): InsightBar[] => rows.map((r) => ({ name: r.name, value: r.share, text: pct(r.share), on: on(r) }));

// --- the world -------------------------------------------------------------------------------------------------------

function worldProduction(h: HistoryFile): Rule[] {
  const rules: Rule[] = [], y = h.to, past = y - YEARS;
  const records = FUELS.filter((f) => {
    const now = worldValue(h, f, y);
    return now != null && h.world[f].every((v) => (v ?? 0) <= now);
  });
  if (records.length) {
    rules.push({
      end: y,
      insight: {
        id: 'world-record', topic: 'production', period: String(y),
        title: records.length === 2 ? 'World production of oil and of gas reached a record' : `World ${records[0]} production reached a record`,
        // the energy of both on one scale, as in History
        chart: {
          kind: 'lines', time: 'year', caption: 'World production since 1900, million barrels of oil equivalent a day',
          lines: FUELS.map((f) => ({ key: f, name: capital(f), hue: f })),
          rows: Array.from({ length: y - Math.max(h.from, 1900) + 1 }, (_, i) => { const t = Math.max(h.from, 1900) + i; return { t, oil: worldValue(h, 'oil', t), gas: worldValue(h, 'gas', t) }; }),
          text: (twh) => `${fmt(twhToMbd(twh), 1)} Mboe/d`,
        },
        see: { to: 'history', year: y, fuel: 'total' },
      },
    });
  }
  for (const fuel of FUELS) {
    const now = rankProducers(h, fuel, y, Infinity), before = new Map(rankProducers(h, fuel, past, Infinity).map((r) => [r.code, r]));
    const moved = now.flatMap((r) => { const b = before.get(r.code); return b ? [{ r, was: b.share, by: r.share - b.share }] : []; }).sort((a, b) => Math.abs(b.by) - Math.abs(a.by))[0];
    if (moved && Math.abs(moved.by) >= LEAST.shareChange) {
      const { r, was, by } = moved;
      rules.push({
        end: y, what: `${r.code}:${fuel}:${by > 0 ? 'up' : 'down'}`,
        insight: {
          id: `world-share-${fuel}`, topic: 'production', period: `${past}–${y}`,
          title: `${capital(of(r.name))} share of world ${fuel} production ${by > 0 ? 'rose' : 'fell'} from ${pct(was)} to ${pct(r.share)}`,
          chart: {
            kind: 'lines', time: 'year', caption: `Share of world ${fuel} production, ${named(r.name)}`, lines: [{ key: 'v', name: r.name, hue: fuel }],
            rows: Array.from({ length: YEARS + 1 }, (_, i) => ({ t: past + i, v: rankProducers(h, fuel, past + i, Infinity).find((x) => x.code === r.code)?.share ?? null })), text: pct,
          },
          see: { to: 'history', year: y, fuel },
        },
      });
    }
    const three = now.slice(0, 3), share = three.reduce((s, r) => s + r.share, 0);
    if (three.length === 3 && share >= LEAST.topThree) {
      rules.push({
        end: y,
        insight: {
          id: `world-top-${fuel}`, topic: 'production', period: String(y),
          title: `Three countries produced ${pct(share)} of the world’s ${fuel}: ${list(three.map((r) => named(r.name)))}`,
          chart: { kind: 'bars', hue: fuel, caption: `Share of world ${fuel} production, the five largest`, rows: producerBars(now.slice(0, 5), (r) => three.includes(r)) },
          see: { to: 'history', year: y, fuel },
        },
      });
    }
  }
  return rules;
}

/** The newest twelve months of oil against the last full year: what the yearly history cannot show yet. */
function latestOil(c: CountryEnergy | null | undefined, least: number, id: string, subject: string, regions?: (string | null)[]): Rule | null {
  if (!c?.liquids12Kbd || !c.liquidsKbd || !c.liquids12To || !c.liquidsYear) return null;
  const by = c.liquids12Kbd / c.liquidsKbd - 1, end = Number(c.liquids12To.slice(0, 4));
  if (Math.abs(by) < least || end <= c.liquidsYear) return null;
  const months = `12 months to ${dateText(c.liquids12To, 0)}`;
  return {
    end, what: `${id}:oil:${by < 0 ? 'drop' : 'gain'}`, regions,
    insight: {
      id: `${id}-latest`, topic: 'production', period: months,
      title: `${subject} oil production was ${pct(Math.abs(by))} ${by < 0 ? 'lower' : 'higher'} than in ${c.liquidsYear}`,
      chart: { kind: 'bars', hue: 'oil', caption: 'Oil and other liquids', rows: [
        { name: String(c.liquidsYear), value: c.liquidsKbd, text: kbd(c.liquidsKbd) },
        { name: months, value: c.liquids12Kbd, text: kbd(c.liquids12Kbd), on: true },
      ] },
      see: id === 'world' ? { to: 'explore' } : { to: 'report', country: id, tab: 'overview' },
    },
  };
}

function worldTrade(trade: TradeFile): Rule[] {
  const rules: Rule[] = [];
  const arcs = tradeArcs(trade, 'total', { kind: 'world' }), top = topPair(arcs);
  if (top && top.share >= LEAST.pair) {
    const pairs = new Map<string, { name: string; value: number; on: boolean }>();
    for (const a of arcs) {
      const key = `${a.from.id}|${a.to.id}`, p = pairs.get(key) ?? { name: `${a.from.name} → ${a.to.name}`, value: 0, on: a.from.id === top.from.id && a.to.id === top.to.id };
      p.value += a.mtoe;
      pairs.set(key, p);
    }
    const total = arcs.reduce((s, a) => s + a.mtoe, 0);
    rules.push({
      end: Math.min(trade.years.oil, trade.years.gas), regions: [top.from.region, top.to.region],
      insight: {
        id: 'world-pair', topic: 'trade', period: capital(tradeYears(trade, 'total')),
        title: `${pct(top.share)} of the oil and gas traded between regions went from ${named(top.from.name)} to ${named(top.to.name)}`,
        chart: { kind: 'bars', hue: 'both', caption: 'Share of the trade between regions, the five largest', rows: [...pairs.values()].sort((a, b) => b.value - a.value).slice(0, 5).map((p) => ({ ...p, value: p.value / total, text: pct(p.value / total) })) },
        see: { to: 'trade', fuel: 'total' },
      },
    });
  }
  const sold = new Map<string, number>(), nodes = new Map(trade.nodes.map((n) => [n.id, n]));
  for (const f of trade.flows) if (f.fuel === 'lng') sold.set(f.from, (sold.get(f.from) ?? 0) + f.value);
  const all = [...sold.values()].reduce((s, v) => s + v, 0);
  const sellers = [...sold].flatMap(([id, v]) => { const n = nodes.get(id); return n?.code ? [{ code: n.code, name: n.name, share: v / all }] : []; }).sort((a, b) => b.share - a.share);
  if (sellers[0]?.share >= LEAST.lng) {
    rules.push({
      end: trade.years.gas,
      insight: {
        id: 'world-lng', topic: 'trade', period: String(trade.years.gas),
        title: `${capital(named(sellers[0].name))} sold the most LNG, ${pct(sellers[0].share)} of the world’s`,
        chart: { kind: 'bars', hue: 'gas', caption: 'Share of the LNG sold, the five largest countries', rows: sellers.slice(0, 5).map((s, i) => ({ name: s.name, value: s.share, text: pct(s.share), on: !i })) },
        see: { to: 'trade', fuel: 'gas', country: sellers[0].code },
      },
    });
  }
  return rules;
}

function worldPrices(live: LivePrices): Rule[] {
  const rules: Rule[] = [];
  const now = latest(live.daily.brent), before = yearBefore(live.daily.brent);
  if (now && before && before.value > 0 && Math.abs(now.value / before.value - 1) >= LEAST.brent) {
    const by = now.value / before.value - 1;
    rules.push({
      end: Number(now.date.slice(0, 4)), what: `brent:${by > 0 ? 'up' : 'down'}`,
      insight: {
        id: 'brent', topic: 'prices', period: dateText(now.date, 0),
        title: `Brent oil cost ${by >= 2 ? `${timesText(by + 1)} as much as` : `${pct(Math.abs(by))} ${by > 0 ? 'more' : 'less'} than`} a year before`,
        chart: { kind: 'lines', time: 'day', caption: 'Brent, dollars a barrel', lines: [{ key: 'brent', name: 'Brent', hue: 'oil' }], rows: dayRows(live).flatMap((r) => (r.brent == null ? [] : [{ t: r.t, brent: r.brent }])), text: usdExact },
        see: { to: 'prices' },
      },
    });
  }
  // the newest month both have: prices of different months say nothing about each other
  const months = gasMonths(live).filter((m) => m.us != null && m.europe != null), last = months.at(-1);
  if (last?.us && last.europe && last.us > 0 && last.europe / last.us >= LEAST.gasRatio) {
    const r = last.europe / last.us;
    rules.push({
      end: Number(last.date.slice(0, 4)),
      insight: {
        id: 'gas-gap', topic: 'prices', period: dateText(last.date, 0),
        title: `Gas in Europe cost ${r < 1.9 ? `${pct(r - 1)} more than` : `${timesText(r)} as much as`} in the United States`,
        chart: { kind: 'lines', time: 'day', caption: 'Dollars per MMBtu, monthly averages', lines: [{ key: 'europe', name: 'Europe', hue: 'europe' }, { key: 'us', name: 'United States', hue: 'us' }], rows: months.map((m) => ({ t: m.t, europe: m.europe!, us: m.us! })), text: usdExact },
        see: { to: 'prices' },
      },
    });
  }
  return rules;
}

function companyShare(companies: { name: string; equity: number }[], where?: { code: string; name: string }): Rule | null {
  const ranked = companies.filter((c) => c.equity > 0).sort((a, b) => b.equity - a.equity), total = ranked.reduce((s, c) => s + c.equity, 0);
  // with three or four of them it goes without saying
  if (ranked.length < 5) return null;
  const share = ranked.slice(0, 3).reduce((s, c) => s + c.equity, 0) / total;
  return {
    end: Infinity,
    insight: {
      id: where ? `${where.code}-companies` : 'world-companies', topic: 'companies', period: 'Last 12 months, or the latest year with figures',
      title: `Three companies held ${pct(share)} of ${where ? `${of(where.name)} production` : 'the production'} in the data: ${list(ranked.slice(0, 3).map((c) => c.name))}`,
      chart: { kind: 'bars', hue: 'both', caption: 'Share of the production, by ownership', rows: ranked.slice(0, 5).map((c, i) => ({ name: c.name, value: c.equity / total, text: pct(c.equity / total), on: i < 3 })) },
      see: { to: 'companies' },
    },
  };
}

const CO2 = 'CO₂ from burning oil and gas and from flaring';
const co2Line = (name: string, rows: { year: number; v: number | null }[]): InsightChart => ({
  kind: 'lines', time: 'year', caption: `${CO2}, ${name}`, lines: [{ key: 'v', name: 'CO₂', hue: 'co2' }], rows: rows.map((r) => ({ t: r.year, v: r.v })), text: (v) => `${mt(v)} Mt`,
});

function worldEmissions(file: CountryEmissionsFile, nameOf: (code: string, name: string) => string): Rule[] {
  const world = latestBurning(file.world), whole = world && burningSum(world);
  if (!world || !whole) return [];
  const at = (year: number) => file.countries.flatMap((c) => { const r = burningRows(c).find((x) => x.year === year), v = r && burningSum(r); return v ? [{ c, name: nameOf(c.code, c.name), v }] : []; });
  const now = at(world.year).sort((a, b) => b.v - a.v), past = world.year - YEARS;
  const rules: Rule[] = [];
  const top = now[0];
  if (top) {
    rules.push({
      end: world.year,
      insight: {
        id: 'world-emitter', topic: 'emissions', period: String(world.year),
        title: `${capital(named(top.name))} released ${pct(top.v / whole)} of the world’s CO₂ from oil and gas, the most of any country`,
        chart: { kind: 'bars', hue: 'co2', caption: `Share of the world’s ${CO2}`, rows: now.slice(0, 5).map((x, i) => ({ name: x.name, value: x.v / whole, text: pct(x.v / whole), on: !i })) },
        see: { to: 'report', country: top.c.code, tab: 'emissions' },
      },
    });
  }
  const before = new Map(at(past).map((x) => [x.c.code, x.v]));
  const grown = now.flatMap((x) => { const was = before.get(x.c.code); return was ? [{ ...x, was, by: x.v - was }] : []; }).sort((a, b) => b.by - a.by)[0];
  if (grown && grown.by / grown.was >= LEAST.change) {
    rules.push({
      end: world.year,
      insight: {
        id: 'world-emissions-growth', topic: 'emissions', period: `${past}–${world.year}`,
        title: `CO₂ from oil and gas rose the most in ${named(grown.name)}: from ${mt(grown.was)} to ${mt(grown.v)} Mt a year`,
        chart: co2Line(named(grown.name), burningRows(grown.c).filter((r) => r.year >= past && r.year <= world.year).map((r) => ({ year: r.year, v: burningSum(r) }))),
        see: { to: 'report', country: grown.c.code, tab: 'emissions' },
      },
    });
  }
  return rules;
}

/** What the data says about the world, topic by topic; a file that is not there leaves its part out. */
export function worldInsights(d: InsightData, events: HistoryEvent[]): Insight[] {
  const names = new Map(d.countries?.countries.map((c) => [c.code, c.name]));
  const rules = [
    latestOil(d.countries?.world, LEAST.latest, 'world', 'World'),
    ...(d.history ? worldProduction(d.history) : []),
    ...(d.trade ? worldTrade(d.trade) : []),
    ...(d.live ? worldPrices(d.live) : []),
    d.companies && companyShare(d.companies),
    ...(d.emissions ? worldEmissions(d.emissions, (code, name) => names.get(code) ?? name) : []),
  ];
  return rules.flatMap((r) => (r ? [withEvents(r, events)] : []));
}

// --- one country -----------------------------------------------------------------------------------------------------

function countryProduction(h: HistoryFile, code: string, name: string): Rule[] {
  const s = h.countries.find((c) => c.code === code), y = h.to, regions = [regionOf(code)];
  if (!s) return [];
  const rules: Rule[] = [];
  const places = FUELS.map((fuel) => { const all = rankProducers(h, fuel, y, Infinity), i = all.findIndex((r) => r.code === code); return { fuel, all, i, share: all[i]?.share ?? 0 }; });
  const best = places.filter((p) => p.i >= 0 && p.i < LEAST.rank && p.share >= LEAST.rankShare).sort((a, b) => a.i - b.i || b.share - a.share)[0];
  if (best) {
    const rows = best.all.slice(0, 5);
    if (best.i >= 5) rows.push(best.all[best.i]);
    rules.push({
      end: y, regions,
      insight: {
        id: `${code}-rank`, topic: 'production', period: String(y),
        title: `${capital(named(name))} was the world’s ${best.i ? `${ordinal(best.i + 1)} ` : ''}largest producer of ${best.fuel}, with ${pct(best.share)}`,
        chart: { kind: 'bars', hue: best.fuel, caption: `Share of world ${best.fuel} production`, rows: producerBars(rows, (r) => r.code === code) },
        see: { to: 'history', year: y, fuel: best.fuel },
      },
    });
  }
  for (const fuel of FUELS) {
    const at = (year: number) => seriesValue(s, fuel, year);
    const now = at(y);
    if (now == null) continue;
    let peak = { year: y, v: now };
    for (let year = s.from; year < y; year++) { const v = at(year); if (v != null && v > peak.v) peak = { year, v }; }
    const big = (v: number, year: number) => v / (worldValue(h, fuel, year) || Infinity) >= LEAST.ofWorld;
    const base = { topic: 'production' as const, see: { to: 'report' as const, country: code, tab: 'overview' as const } };
    if (y - peak.year >= LEAST.peakAge && now <= LEAST.belowPeak * peak.v && big(peak.v, peak.year)) {
      rules.push({
        end: y, regions, what: `${code}:${fuel}:peak`,
        insight: { ...base, id: `${code}-peak-${fuel}`, period: `${peak.year} and ${y}`, title: `${capital(of(name))} ${fuel} production was ${now > 0 ? pct(now / peak.v) : 'nothing'} of its ${peak.year} peak`, chart: yearLine(fuel, named(name), at, Math.max(s.from, peak.year - 20), y) },
      });
      continue;
    }
    // null is not known, and from nothing there is no change in per cent
    const was = at(y - YEARS);
    if (!was || Math.abs(now / was - 1) < LEAST.change || !(big(now, y) || big(was, y - YEARS))) continue;
    rules.push({
      end: y, regions, what: `${code}:${fuel}:${now > was ? 'up' : 'down'}`,
      insight: { ...base, id: `${code}-change-${fuel}`, period: `${y - YEARS}–${y}`, title: `${capital(of(name))} ${fuel} production ${changed(now, was)}${peak.year === y ? ', to its highest ever' : ''}`, chart: yearLine(fuel, named(name), at, y - YEARS, y) },
    });
  }
  return rules;
}

function countryTrade(trade: TradeFile, c: CountryEnergy): Rule | null {
  const s = shareHeadline(trade, c, 'total');
  if (!s) return null;
  const [main] = s.parts, fuel = s.parts.length === 2 ? 'total' : main.group;
  return {
    end: Math.min(...s.parts.map((p) => trade.years[p.group])), regions: [regionOf(c.code), ...s.parts.map((p) => p.partner.region)],
    insight: {
      id: `${c.code}-partner`, topic: 'trade', period: capital(tradeYears(trade, fuel)), title: s.text,
      chart: {
        kind: 'bars', hue: main.group, caption: `${main.shares.what === 'LNG' ? 'LNG' : capital(main.shares.what)} ${main.side === 'buys' ? 'imports by seller' : 'exports by buyer'}`,
        rows: main.shares.rows.slice(0, 5).map((r) => { const end = main.side === 'buys' ? r.arc.from : r.arc.to; return { name: end.name, value: r.share, text: pct(r.share), on: end.id === main.partner.id }; }),
      },
      see: { to: 'trade', fuel, country: c.code },
    },
  };
}

/** Production against use, where both are of the same year. */
function countryBalance(c: CountryEnergy): Rule | null {
  const year = c.oilProductionYear;
  if (!year || [c.oilConsumptionYear, c.gasProductionYear, c.gasConsumptionYear].some((y) => y !== year)) return null;
  const made = countryValue(c, 'total', 'production'), used = countryValue(c, 'total', 'consumption');
  if (made == null || !used) return null;
  // the source has no energy figure yet for some new producers (Guyana, Senegal) and writes 0: its own barrels say otherwise
  if (twhToMbd(c.oilProductionTwh ?? 0) * 1000 < (c.crudeKbd ?? 0) / 1.5 || twhToBcm(c.gasProductionTwh ?? 0) < (c.gasBcm ?? 0) / 1.5) return null;
  const r = made / used;
  if (r >= 0.9 && r < 1.5) return null;
  const mtoe = (twh: number) => `${fmt(toMtoe(twh), toMtoe(twh) < 10 ? 1 : 0)} Mtoe`;
  return {
    end: year, regions: [regionOf(c.code)],
    insight: {
      id: `${c.code}-balance`, topic: 'trade', period: String(year),
      title: `${capital(named(c.name))} produced ${r >= 1.9 ? `${timesText(r)} as much oil and gas as` : r >= 1 ? `${pct(r - 1)} more oil and gas than` : `${made > 0 ? pct(r) : 'none'} of the oil and gas`} it used`,
      chart: { kind: 'bars', hue: 'both', caption: `${capital(FUEL_WORDS.total)}, a year`, rows: [{ name: 'Produced', value: made, text: mtoe(made), on: true }, { name: 'Used', value: used, text: mtoe(used) }] },
      see: { to: 'trade', fuel: 'total', country: c.code },
    },
  };
}

function countryEmissions(file: CountryEmissionsFile, code: string, name: string): Rule | null {
  const c = file.countries.find((x) => x.code === code), now = latestBurning(c), v = now && burningSum(now);
  if (!c || !now || !v) return null;
  const rows = burningRows(c).map((r) => ({ year: r.year, v: burningSum(r) })), past = now.year - YEARS;
  const was = rows.find((r) => r.year === past)?.v, world = burningRows(file.world).find((r) => r.year === now.year), whole = world && burningSum(world);
  if (!was || !whole || v / whole < LEAST.emitter / 10) return null;
  const big = v / whole >= LEAST.emitter, by = Math.abs(v / was - 1) >= LEAST.change;
  if (!big && !by) return null;
  return {
    end: now.year, regions: [regionOf(code)],
    insight: {
      id: `${code}-emissions`, topic: 'emissions', period: by ? `${past}–${now.year}` : String(now.year),
      title: by ? `${capital(of(name))} CO₂ from oil and gas ${changed(v, was)}${big ? `, to ${pct(v / whole)} of the world’s` : ''}` : `${capital(named(name))} released ${pct(v / whole)} of the world’s CO₂ from oil and gas`,
      chart: co2Line(named(name), rows.filter((r) => r.year >= past)),
      see: { to: 'report', country: code, tab: 'emissions' },
    },
  };
}

/** What the data says about one country (ISO3). */
export function countryInsights(d: InsightData, code: string, events: HistoryEvent[]): Insight[] {
  const c = d.countries?.countries.find((x) => x.code === code);
  if (!c) return [];
  const rules = [
    latestOil((c.liquidsKbd ?? 0) >= LEAST.ofWorld * (d.countries?.world?.liquidsKbd ?? Infinity) ? c : null, LEAST.countryLatest, code, capital(of(c.name)), [regionOf(code)]),
    ...(d.history ? countryProduction(d.history, code, c.name) : []),
    d.trade && countryTrade(d.trade, c),
    countryBalance(c),
    d.companies && companyShare(d.companies, c),
    d.emissions && countryEmissions(d.emissions, code, c.name),
  ];
  return rules.flatMap((r) => (r ? [withEvents(r, events)] : []));
}

/** The countries one can choose, by name. */
export const insightCountries = (file: CountriesFile | null): { code: string; name: string }[] =>
  (file?.countries ?? []).filter((c) => (countryValue(c, 'total', 'production') ?? 0) > 0 || (countryValue(c, 'total', 'consumption') ?? 0) > 0)
    .map(({ code, name }) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
