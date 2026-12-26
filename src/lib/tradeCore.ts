/**
 * Oil and gas trade in three steps (docs/superpowers/specs/2026-12-25-trade-overview-design.md): between the regions of
 * the world, of one region split by country, and of one country. Everything is summed here from trade.json, so the map
 * and the panel show the same lines. Without the map and the page, so it can be tested (scripts/trade.test.mjs).
 */
import { FLOW_GROUP, FLOW_LABELS, countryValue, flowsForFuel } from './energy.ts';
import type { CountryEnergy, TradeFile, TradeFlow, TradeNode, WorldFuel } from '../types';

export type TradeRegionId = 'na' | 'sca' | 'eu' | 'cis' | 'me' | 'af' | 'ap';
export type TradeGroup = 'oil' | 'gas';
/** What the lines are about: the world, one region, or one country (ISO3). */
export type TradeScope = { kind: 'world' } | { kind: 'region'; id: TradeRegionId } | { kind: 'country'; code: string };

export interface TradeRegion { id: TradeRegionId; name: string; /** where its circle stands */ lon: number; lat: number }
export const TRADE_REGIONS: TradeRegion[] = [
  { id: 'na', name: 'North America', lon: -100, lat: 43 },
  { id: 'sca', name: 'South & Central America', lon: -60, lat: -10 },
  { id: 'eu', name: 'Europe', lon: 10, lat: 50 },
  { id: 'cis', name: 'Russia & CIS', lon: 72, lat: 60 },
  { id: 'me', name: 'Middle East', lon: 47, lat: 26 },
  { id: 'af', name: 'Africa', lon: 19, lat: 4 },
  { id: 'ap', name: 'Asia Pacific', lon: 108, lat: 25 },
];
const REGION_BY_ID = new Map(TRADE_REGIONS.map((r) => [r.id, r]));
export const tradeRegion = (id: TradeRegionId): TradeRegion => REGION_BY_ID.get(id)!;
export const isTradeRegion = (id: unknown): id is TradeRegionId => REGION_BY_ID.has(id as TradeRegionId);

/** ISO3 codes and the source's own sums ("af-n" North Africa), divided as the Energy Institute divides the world. */
const MEMBERS: Record<TradeRegionId, string> = {
  na: 'CAN MEX USA BMU GRL SPM',
  sca: `sca sca-other am-other ABW AIA ARG ATG BES BHS BLM BLZ BOL BRA BRB CHL COL CRI CUB CUW CYM DMA DOM ECU FLK GLP GRD GTM GUF GUY HND
    HTI JAM KNA LCA MAF MSR MTQ NIC PAN PER PRI PRY SLV SUR SXM TCA TTO URY VCT VEN VGB VIR`,
  eu: `eu eu-other eu-eu eu-noneu eu-other-eu eu-rest ALA ALB AND AUT BEL BGR BIH CHE CYP CZE DEU DNK ESP EST FIN FRA FRO GBR GEO GGY GIB
    GRC HRV HUN IMN IRL ISL ITA JEY LIE LTU LUX LVA MCO MKD MLT MNE NLD NOR POL PRT ROU SJM SMR SRB SVK SVN SWE TUR UKR VAT XKS XKX`,
  cis: 'cis cis-other ARM AZE BLR KAZ KGZ MDA RUS TJK TKM UZB',
  me: 'me me-other ARE BHR IRN IRQ ISR JOR KWT LBN OMN PSE QAT SAU SYR YEM',
  af: `af af-n af-w af-es af-other meaf-other AGO BDI BEN BFA BWA CAF CIV CMR COD COG COM CPV DJI DZA EGY ERI ESH ETH GAB GHA GIN GMB GNB
    GNQ KEN LBR LBY LSO MAR MDG MLI MOZ MRT MUS MWI MYT NAM NER NGA REU RWA SDN SEN SHN SLE SOM SSD STP SWZ SYC TCD TGO TUN TZA UGA ZAF ZMB ZWE`,
  ap: `ap ap-other aus AFG ASM AUS BGD BRN BTN CCK CHN COK CXR FJI FSM GUM HKG IDN IND JPN KHM KIR KOR LAO LKA MAC MDV MHL MMR MNG MNP MYS NCL
    NFK NIU NPL NRU NZL PAK PCN PHL PLW PNG PRK PYF SGP SLB THA TKL TLS TON TUV TWN VNM VUT WAK WLF WSM`,
};
const REGION_OF = new Map(Object.entries(MEMBERS).flatMap(([id, list]) => list.trim().split(/\s+/).map((c) => [c, id as TradeRegionId] as const)));
/** The region of a country (ISO3) or of one of the source's own sums; null for an end nobody knows. */
export const regionOf = (id: string): TradeRegionId | null => REGION_OF.get(id) ?? null;

/** One step of the way from the world to what is open; `to`: where it leads, null for the open page itself. */
export interface TradeCrumb { name: string; to: 'world' | 'region' | null }
/** World › Europe › Norway; nothing when the world is open. The region: only when the country was opened from it. */
export function tradeCrumbs(country: { name: string } | null, region: TradeRegionId | null): TradeCrumb[] {
  if (!country && !region) return [];
  const world: TradeCrumb = { name: 'World', to: 'world' };
  if (!country) return [world, { name: tradeRegion(region!).name, to: null }];
  return [world, ...(region ? [{ name: tradeRegion(region).name, to: 'region' as const }] : []), { name: country.name, to: null }];
}
/** What a click on the empty map or Esc lets go of: a line kept by a click, an open object, then the country or region. */
export const letGo = (open: { flow: boolean; object: boolean; trade: boolean }): 'flow' | 'object' | 'trade' | null =>
  open.flow ? 'flow' : open.object ? 'object' : open.trade ? 'trade' : null;

/** One end of a line: a country, one of the source's sums, or a whole region ("r:me"). */
export interface TradeEnd { id: string; name: string; lon: number; lat: number; region: TradeRegionId; /** ISO3 when it is a country */ code?: string }
/** One line: all flows of a fuel (crude + products, pipeline + LNG) from one end to the other. */
export interface TradeArc {
  id: string;
  from: TradeEnd;
  to: TradeEnd;
  group: TradeGroup;
  /** the volume in the source's unit */
  value: number;
  unit: string;
  /** the volume in the common unit, what lines are compared in */
  mtoe: number;
  year: number;
  parts: TradeFlow[];
}

const regionEnd = (id: TradeRegionId): TradeEnd => ({ ...tradeRegion(id), id: `r:${id}`, region: id });
const nodeEnd = (n: TradeNode, region: TradeRegionId): TradeEnd => ({ id: n.id, name: n.name, lon: n.lon, lat: n.lat, region, ...(n.code ? { code: n.code } : {}) });

/** The lines of a step, the largest first. Flows with an end the app does not know are left out. */
export function tradeArcs(trade: TradeFile, fuel: WorldFuel, scope: TradeScope): TradeArc[] {
  const nodes = new Map(trade.nodes.map((n) => [n.id, n]));
  const arcs = new Map<string, TradeArc>();
  for (const f of flowsForFuel(trade, fuel)) {
    const a = nodes.get(f.from), b = nodes.get(f.to), ra = regionOf(f.from), rb = regionOf(f.to);
    if (!a || !b || !ra || !rb) continue;
    if (scope.kind === 'world' && ra === rb) continue;
    if (scope.kind === 'region' && ra !== scope.id && rb !== scope.id) continue;
    if (scope.kind === 'country' && f.from !== scope.code && f.to !== scope.code) continue;
    const end = (n: TradeNode, r: TradeRegionId) => (scope.kind === 'country' || (scope.kind === 'region' && r === scope.id) ? nodeEnd(n, r) : regionEnd(r));
    const from = end(a, ra), to = end(b, rb), group = FLOW_GROUP[f.fuel];
    const id = `${from.id}|${to.id}|${group}`;
    const arc = arcs.get(id) ?? { id, from, to, group, value: 0, unit: f.unit, mtoe: 0, year: f.year, parts: [] };
    arc.value += f.value;
    arc.mtoe += f.mtoe;
    arc.parts.push(f);
    arcs.set(id, arc);
  }
  return [...arcs.values()].sort((x, y) => y.mtoe - x.mtoe);
}

/** The years the trade figures are from: "oil 2024, gas 2025". */
export const tradeYears = (trade: TradeFile, fuel: WorldFuel): string =>
  (['oil', 'gas'] as const).filter((g) => fuel === 'total' || fuel === g).map((g) => `${g} ${trade.years[g]}`).join(', ');

/** So many lines tell the story of a step; the rest is one click away ("All"). */
export const MAIN_FLOWS = 12;
export const shownArcs = <T,>(arcs: T[], all: boolean): T[] => (all ? arcs : arcs.slice(0, MAIN_FLOWS));

/** Traded with other regions (out, in) and between the countries inside, Mtoe. */
export function regionTotals(trade: TradeFile, fuel: WorldFuel): Map<TradeRegionId, { out: number; in: number; inside: number }> {
  const totals = new Map(TRADE_REGIONS.map((r) => [r.id, { out: 0, in: 0, inside: 0 }]));
  const known = new Set(trade.nodes.map((n) => n.id));
  for (const f of flowsForFuel(trade, fuel)) {
    const a = regionOf(f.from), b = regionOf(f.to);
    if (!a || !b || !known.has(f.from) || !known.has(f.to)) continue;
    if (a === b) totals.get(a)!.inside += f.mtoe;
    else {
      totals.get(a)!.out += f.mtoe;
      totals.get(b)!.in += f.mtoe;
    }
  }
  return totals;
}

const hasFlows = (trade: TradeFile, code: string, fuel: WorldFuel) => flowsForFuel(trade, fuel).some((f) => f.from === code || f.to === code);

/** What is drawn for a step: a country the source does not list for this fuel is drawn as its region. */
export function drawnScope(trade: TradeFile, fuel: WorldFuel, scope: TradeScope): TradeScope {
  if (scope.kind !== 'country' || hasFlows(trade, scope.code, fuel)) return scope;
  const id = regionOf(scope.code);
  return id ? { kind: 'region', id } : { kind: 'world' };
}

/** The fuels a country makes or uses, but whose trade the source counts in a regional sum only. */
export function unlisted(trade: TradeFile, country: CountryEnergy, fuel: WorldFuel): TradeGroup[] {
  return (['oil', 'gas'] as const).filter((g) => (fuel === 'total' || fuel === g)
    && ((countryValue(country, g, 'production') ?? 0) > 0 || (countryValue(country, g, 'consumption') ?? 0) > 0)
    && !hasFlows(trade, country.code, g));
}

/**
 * The gas listed for this country is its LNG only: pipeline gas to its region is counted in sums, never per country
 * (the source has Europe's as "European Union" and "Non-EU Europe").
 */
export function onlyLng(trade: TradeFile, code: string, fuel: WorldFuel): boolean {
  if (fuel === 'oil') return false;
  const region = regionOf(code);
  const countries = new Set(trade.nodes.filter((n) => n.code).map((n) => n.id));
  const piped = trade.flows.filter((f) => f.fuel === 'pipeline' && regionOf(f.to) === region);
  return piped.length > 0 && !piped.some((f) => countries.has(f.to)) && trade.flows.some((f) => f.fuel === 'lng' && f.to === code);
}

/** The two ends with the most trade from one to the other, oil and gas together, and its share of all of `arcs`. */
export function topPair(arcs: TradeArc[]): { from: TradeEnd; to: TradeEnd; share: number } | null {
  const pairs = new Map<string, { from: TradeEnd; to: TradeEnd; mtoe: number }>();
  let total = 0;
  for (const a of arcs) {
    const key = `${a.from.id}|${a.to.id}`;
    const p = pairs.get(key) ?? { from: a.from, to: a.to, mtoe: 0 };
    p.mtoe += a.mtoe;
    total += a.mtoe;
    pairs.set(key, p);
  }
  const top = [...pairs.values()].sort((x, y) => y.mtoe - x.mtoe)[0];
  return top ? { from: top.from, to: top.to, share: top.mtoe / total } : null;
}

// --- shares of a country's trade --------------------------------------------------------------------------------------

export interface Share { arc: TradeArc; share: number; /** the partner is one of the source's sums, not one country */ sum: boolean }
export interface Shares {
  /** what it is the shares of: "LNG" where the source lists nothing else for a buyer – its pipeline gas may be in a sum */
  what: 'oil' | 'gas' | 'LNG';
  total: number;
  unit: string;
  mtoe: number;
  rows: Share[];
}
/** How what a country buys (or sells) of a fuel is divided between its partners, largest first; null when none is listed. */
export function shares(trade: TradeFile, code: string, group: TradeGroup, side: 'buys' | 'sells'): Shares | null {
  const [own, partner] = side === 'buys' ? (['to', 'from'] as const) : (['from', 'to'] as const);
  const arcs = tradeArcs(trade, group, { kind: 'country', code }).filter((a) => a[own].id === code);
  const total = arcs.reduce((s, a) => s + a.value, 0);
  if (!(total > 0)) return null;
  const lng = side === 'buys' && arcs.every((a) => a.parts.every((f) => f.fuel === 'lng'));
  return { what: lng ? 'LNG' : group, total, unit: arcs[0].unit, mtoe: arcs.reduce((s, a) => s + a.mtoe, 0), rows: arcs.map((arc) => ({ arc, share: arc.value / total, sum: !arc[partner].code })) };
}

const WITH_THE = /^(United (States|Kingdom|Arab Emirates)|Netherlands|Philippines|Middle East)$/;
/** a name as it stands in a sentence: "the United States" */
export const named = (name: string) => (WITH_THE.test(name) ? `the ${name}` : name);
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const partOf = (share: number) => (share > 0.9999 ? 'all' : share >= 0.995 ? 'nearly all' : `${Math.round(share * 100)} %`);
/** A partner smaller than this makes no headline. */
const HEADLINE_SHARE = 0.1;

/** What a country's largest partners are, in words, and what that rests on. */
export interface ShareHeadline {
  text: string;
  /** the fuels it speaks of, with the partner and all the shares */
  parts: { group: TradeGroup; side: 'buys' | 'sells'; partner: TradeEnd; shares: Shares }[];
}

/**
 * "China got 17 % of its oil imports and 28 % of its gas imports from Russia": per fuel the largest partner that is a
 * country, in the direction the country mostly trades. Said of imports and exports, not of all it uses: it may
 * have production of its own. null when nothing can be said (partners are sums, or it is not listed).
 */
export function shareHeadline(trade: TradeFile, country: { code: string; name: string }, fuel: WorldFuel): ShareHeadline | null {
  const parts = (['oil', 'gas'] as const).filter((g) => fuel === 'total' || fuel === g).flatMap((g) => {
    const buys = shares(trade, country.code, g, 'buys'), sells = shares(trade, country.code, g, 'sells');
    const buyer = (buys?.mtoe ?? 0) >= (sells?.mtoe ?? 0);
    const list = buyer ? buys : sells;
    const top = list?.rows.find((r) => !r.sum);
    if (!list || !top || top.share < HEADLINE_SHARE) return [];
    const end = buyer ? top.arc.from : top.arc.to;
    return [{
      verb: buyer ? 'got' : 'sent',
      what: `${partOf(top.share)} of its ${list.what} ${buyer ? 'imports' : 'exports'}`,
      partner: `${buyer ? 'from' : 'to'} ${named(end.name)}`,
      basis: { group: g, side: buyer ? 'buys' as const : 'sells' as const, partner: end, shares: list },
    }];
  });
  if (!parts.length) return null;
  const [a, b] = parts;
  const text = !b ? `${a.verb} ${a.what} ${a.partner}`
    : a.verb !== b.verb ? `${a.verb} ${a.what} ${a.partner} and ${b.verb} ${b.what} ${b.partner}`
    : a.partner === b.partner ? `${a.verb} ${a.what} and ${b.what} ${a.partner}`
    : `${a.verb} ${a.what} ${a.partner} and ${b.what} ${b.partner}`;
  return { text: `${capital(named(country.name))} ${text}`, parts: parts.map((p) => p.basis) };
}

export const scopeKey = (s: TradeScope): string => (s.kind === 'world' ? 'world' : s.kind === 'region' ? `r:${s.id}` : s.code);

// --- figures ---------------------------------------------------------------------------------------------------------

const TWH_PER_MTOE = 11.63;
export const toMtoe = <T extends number | undefined>(twh: T): T => (twh == null ? twh : twh / TWH_PER_MTOE) as T;

const figure = (v: number) => (v < 10 ? String(Math.round(v * 10) / 10) : Math.round(v).toLocaleString('en'));
/** "966 Mt", "7.4 bcm" */
export const volumeText = (a: { value: number; unit: string }): string => `${figure(a.value)} ${a.unit}`;
/** "880 Mt crude oil · 86 Mt oil products" */
export function flowParts(arc: TradeArc): string {
  const sums = new Map<TradeFlow['fuel'], number>();
  for (const f of arc.parts) sums.set(f.fuel, (sums.get(f.fuel) ?? 0) + f.value);
  return [...sums].sort((x, y) => y[1] - x[1]).map(([fuel, value]) => `${volumeText({ value, unit: arc.unit })} ${FLOW_LABELS[fuel]}`).join(' · ');
}

/** "966 Mt oil: 816 Mt crude oil · 151 Mt oil products", or only "100 bcm LNG" when it is all of one kind. */
export const arcText = (arc: TradeArc): string => (new Set(arc.parts.map((f) => f.fuel)).size > 1 ? `${volumeText(arc)} ${arc.group}: ${flowParts(arc)}` : flowParts(arc));

// --- lines on the map ------------------------------------------------------------------------------------------------

type Point = { lon: number; lat: number };
const STEPS = 32;
/** Oil and gas between the same two ends are bowed differently: side by side instead of on top of each other. */
const BOW: Record<TradeGroup, number> = { oil: 0.2, gas: 0.34 };

/** An arc bowed to the right of the travel direction, so A→B and B→A stand apart. It goes the short way round the globe: past ±180° if need be. */
export function arcLine(a: Point, b: Point, group: TradeGroup): [number, number][] {
  const { lon: ax, lat: ay } = a, by = b.lat;
  const bx = b.lon - ax > 180 ? b.lon - 360 : b.lon - ax < -180 ? b.lon + 360 : b.lon;
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(BOW[group] * len, 80 * BOW[group]);
  const cx = (ax + bx) / 2 + (dy / len) * bow, cy = (ay + by) / 2 - (dx / len) * bow;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS, u = 1 - t;
    return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by];
  });
}

const mercator = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
/** Where the arrowhead stands, a share `t` along the line (away from the end where lines meet), and its angle on the screen, clockwise from right. */
export function arcMark(line: [number, number][], t = 0.6): { at: [number, number]; angle: number } {
  const i = Math.round((line.length - 1) * t);
  const [x0, y0] = line[i - 1], [x1, y1] = line[i + 1];
  return { at: line[i], angle: (-Math.atan2(mercator(y1) - mercator(y0), x1 - x0) * 180) / Math.PI };
}

/**
 * The box around lines: [west, south, east, north], null without lines. Lines over the date line are moved to the side
 * of `lon` (left out: of the end most of them share), else the box would go around the globe.
 */
export function arcsBox(arcs: TradeArc[], lon?: number): [number, number, number, number] | null {
  if (!arcs.length) return null;
  let anchor = lon;
  if (anchor == null) {
    const uses = new Map<number, number>();
    for (const e of arcs.flatMap((a) => [a.from, a.to])) uses.set(e.lon, (uses.get(e.lon) ?? 0) + 1);
    anchor = [...uses].sort((x, y) => y[1] - x[1])[0][0];
  }
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const a of arcs) {
    const line = arcLine(a.from, a.to, a.group);
    const mid = (line[0][0] + line[line.length - 1][0]) / 2;
    const shift = Math.round((anchor - mid) / 360) * 360;
    for (const [x, y] of line) {
      w = Math.min(w, x + shift);
      e = Math.max(e, x + shift);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
  }
  return [w, s, e, n];
}
