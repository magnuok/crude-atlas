/**
 * The panel's place: Whole world, a country (c:XX), a basin (b:id) or a map area (view + snapshot box).
 * What it is called, which rows it counts, what its numbers rest on, and the companies within it.
 */
import { inWhere } from './browseCore.ts';
import type { BrowseRow } from './browseCore.ts';
import type { Company, CountryEnergy } from '../src/types.ts';

export interface Place {
  /** world | c:<ISO2> | b:<basin id> | view */
  where: string;
  /** the map's bounds when the map area was taken */
  viewBox?: [number, number, number, number];
}

export interface AreaCountries {
  /** country codes, largest production first */
  names: string[];
  more: number;
}

export interface CompanyInPlace {
  c: Company;
  equity: number;
  operated: number;
  /** fields of the company in the place */
  n: number;
  /** net reserves (Norwegian shelf total) */
  reserves: number;
}

export interface OfficialProduction {
  /** all liquids, thousand barrels a day */
  oilKbd: number | null;
  /** "12 months to Aug 2026" or "2025" */
  oilPeriod: string | null;
  /** dry gas, billion cubic metres a year */
  gasBcm: number | null;
  gasPeriod: string | null;
  /** oil and gas together, thousand barrels of oil equivalent a day */
  kboed: number;
  /** crude and condensate (all liquids when EIA has no crude figure) and gas, kboe/d – what field data measures */
  fieldBasisKboed: number;
  /** of world production (0–1); null for the world itself */
  oilShare: number | null;
  gasShare: number | null;
}

export type CompanyMetric = 'equity12' | 'operated12' | 'remainingNet';

type Box = [number, number, number, number];

/** Regions whose company numbers come from the authorities' own field and licence data (not GEM estimates). */
export const REPORTED_REGIONS: string[] = ['no', 'uk', 'dk', 'br', 'gom', 'nfl'];
/** GEM's regions where regulators report many fields' production; the data check (checkBasis) says when one is missing. */
const MIXED_REGIONS = ['ca', 'mx', 'sa', 'us'];

/** The rows of a place; the world is every row. */
export function placeRows<T extends BrowseRow>(rows: T[], place: Place | null): T[] {
  if (!place || place.where === 'world') return rows;
  return rows.filter((r) => inWhere(r, place.where, place.viewBox));
}

/** Countries of a map area, by production of its fields: the top three by code, and how many more. Only where nothing produces are the others named. */
export function areaCountries(fields: BrowseRow[], box: [number, number, number, number]): AreaCountries {
  const by = new Map();
  for (const f of placeRows(fields, { where: 'view', viewBox: box })) {
    if (!f.country) continue;
    by.set(f.country, (by.get(f.country) ?? 0) + (Number(f.oe12) || 0));
  }
  const producing = [...by].filter(([, v]) => v > 0);
  const codes = (producing.length ? producing : [...by]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
  return { names: codes.slice(0, 3), more: Math.max(0, codes.length - 3) };
}

/** "Whole world", "Norway", "North Sea", "Map area · Norway, United Kingdom +2" */
export function placeLabel(place: Place | null, { countryName, basinName, area }: { countryName: (code: string) => string; basinName: (id: string) => string; area?: AreaCountries }): string {
  const w = place?.where ?? 'world';
  if (w.startsWith('c:')) return countryName(w.slice(2));
  if (w.startsWith('b:')) return basinName(w.slice(2));
  if (w === 'view') {
    if (!area?.names.length) return 'Map area';
    return `Map area · ${area.names.map(countryName).join(', ')}${area.more ? ` +${area.more}` : ''}`;
  }
  return 'Whole world';
}

/** What a place's numbers rest on: the authorities' reported data, GEM estimates or both. */
export function dataBasis(regionIds: string[], sources: Record<string, string>): { kind: 'reported' | 'estimates' | 'mixed'; text: string } {
  const ids = [...new Set(regionIds)];
  const reported = ids.filter((id) => REPORTED_REGIONS.includes(id));
  if (reported.length && reported.length === ids.length) {
    return { kind: 'reported', text: `Reported data: ${[...new Set(reported.map((id) => sources[id] ?? id))].join(', ')}` };
  }
  if (!reported.length && !ids.some((id) => MIXED_REGIONS.includes(id))) return { kind: 'estimates', text: 'Estimates (GEM) – not company-reported' };
  return { kind: 'mixed', text: 'Reported where available, estimates elsewhere' };
}

/**
 * What a field's production figure is, for its fact box, a line in a list and a link preview. `prodBasis` is set for
 * estimates, capacities and published production only (scripts/fetch-gem.mjs); `prodYear` alone also stands on fields that report monthly.
 */
export function productionPeriod(p: Record<string, unknown>): { tile: string; row: string; sentence: string } {
  if (p.prodBasis === 'estimate') return { tile: `estimate for ${p.prodYear}`, row: ` in ${p.prodYear}`, sentence: ` in ${p.prodYear} (estimate)` };
  if (p.prodBasis === 'published') return { tile: `in ${p.prodYear}`, row: ` in ${p.prodYear}`, sentence: ` in ${p.prodYear}` };
  if (p.prodBasis === 'capacity') {
    return Number(p.gas12) > 0
      ? { tile: 'oil capacity + gas estimate', row: ' capacity', sentence: ' – oil production capacity and a gas estimate' }
      : { tile: `capacity, ${p.prodYear}`, row: ' capacity', sentence: ` production capacity (${p.prodYear})` };
  }
  return { tile: 'last 12 months', row: '', sentence: ' over the last 12 months' };
}

/** The period behind a place's field numbers (dataBasis' kind): a short note, and in a sentence. */
export function fieldPeriod(kind: 'reported' | 'estimates' | 'mixed'): { note: string; text: string } {
  if (kind === 'reported') return { note: 'last 12 months', text: 'last 12 months of production' };
  if (kind === 'estimates') return { note: 'latest estimates', text: 'the latest estimate of each field’s production' };
  return { note: 'last 12 months or latest estimate', text: 'each field’s last 12 months of production, or its latest estimate' };
}

/**
 * The period behind the companies' production in a place, and (equity) where operators are counted as owners:
 * only the reported regions have twelve months for every field, elsewhere many have one figure a year.
 */
export function companyPeriod(kind: 'reported' | 'estimates' | 'mixed', equity = true): string {
  if (kind === 'reported') return 'Last 12 months of reported production.';
  const period = 'The last 12 months, or the latest year with figures, depending on the field.';
  return equity ? `${period} Where owners are not published, as in British Columbia, the operators stand in for them.` : period;
}

/** Net reserves exist for the Norwegian shelf only (Sodir): every field of the place must be Norwegian. */
export function reservesAvailable(fields: BrowseRow[]): boolean {
  return fields.length > 0 && fields.every((f) => f.region === 'no');
}

/**
 * Companies' equity and operated production in a place. `fields` null = the world: the companies' totals.
 * Reserves are only reported per company for the whole Norwegian shelf, so a company in the place carries its
 * shelf total (shown only where the place is Norway – see metricsFor).
 */
export function companiesInPlace(companies: Company[], fields: BrowseRow[] | null): CompanyInPlace[] {
  if (!fields) {
    return companies
      .map((c) => ({ c, equity: c.equity12, operated: c.operated12, n: c.fields.length, reserves: c.remainingNet }))
      .filter((x) => x.equity > 0 || x.operated > 0 || x.reserves > 0);
  }
  const inPlace = new Set(fields.map((f) => f.id));
  const out = [];
  for (const c of companies) {
    let equity = 0, operated = 0, n = 0;
    for (const f of c.fields) {
      if (!inPlace.has(f.id)) continue;
      n++;
      equity += ((f.share ?? 0) / 100) * f.oe12;
      if (f.operator) operated += f.oe12;
    }
    if (n > 0 && (equity > 0 || operated > 0 || c.remainingNet > 0)) out.push({ c, equity, operated, n, reserves: c.remainingNet });
  }
  return out;
}

/**
 * The company measures a place can rank by. Net reserves are reported per company for the whole Norwegian
 * shelf only (Sodir), so they are offered for Norway – never for the world, a basin or a map area, where a
 * shelf total would read as the place's own.
 */
export function metricsFor(where: string, fields: BrowseRow[] | null): CompanyMetric[] {
  const base: CompanyMetric[] = ['equity12', 'operated12'];
  return where === 'c:NO' && fields && reservesAvailable(fields) ? [...base, 'remainingNet'] : base;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** kboe/d of one bcm a year: 1 bcm of gas = 1 million Sm³ o.e. (the Norwegian convention the field data uses) */
const KBOED_PER_BCM = 6.2898e3 / 365;

/**
 * A country's or the world's production from official statistics (EIA, countries.json): oil as all liquids
 * (kb/d, the last 12 months when EIA has them monthly, else its latest year), dry gas (bcm/yr), both together
 * in kboe/d, the same with crude and condensate in place of all liquids (what field data measures; for the
 * fields' coverage), and each as a share of the world. null when EIA has neither.
 */
export function officialProduction(e: CountryEnergy | null | undefined, world: CountryEnergy | null | undefined): OfficialProduction | null {
  if (!e) return null;
  const oilKbd = e.liquids12Kbd ?? e.liquidsKbd ?? null;
  const gasBcm = e.gasBcm ?? null;
  if (oilKbd == null && gasBcm == null) return null;
  const oilPeriod = e.liquids12Kbd != null && e.liquids12To ? `12 months to ${MONTHS[Number(e.liquids12To.slice(5)) - 1]} ${e.liquids12To.slice(0, 4)}` : e.liquidsYear != null ? String(e.liquidsYear) : null;
  const isWorld = !world || e === world || e.code === world.code;
  const wOil = world?.liquids12Kbd ?? world?.liquidsKbd;
  const share = (v: number | null | undefined, w: number | null | undefined) => (isWorld || v == null || !w ? null : Math.round((v / w) * 1000) / 1000);
  return {
    oilKbd,
    oilPeriod,
    gasBcm,
    gasPeriod: e.gasYear != null ? String(e.gasYear) : null,
    kboed: (oilKbd ?? 0) + (gasBcm ?? 0) * KBOED_PER_BCM,
    // like for like with the fields: crude and condensate (no NGL, biofuels, refinery gain) and gas
    fieldBasisKboed: (e.crudeKbd ?? oilKbd ?? 0) + (gasBcm ?? 0) * KBOED_PER_BCM,
    oilShare: share(oilKbd, wOil),
    gasShare: share(gasBcm, world?.gasBcm),
  };
}

/** The field data's production as a share of the official total; `above` when it is more than 5 % over it. */
export function fieldCoverage(fieldKboed: number, officialKboed: number): { pct: number; above: boolean } | null {
  if (!(officialKboed > 0)) return null;
  const r = fieldKboed / officialKboed;
  return { pct: Math.round(r * 100), above: r > 1.05 };
}

/** Every producing field in the data lies in here [w, s, e, n] (scripts/check-data.mjs checks it). */
export const FIELD_EXTENT: Box = [-170, -56, 180, 76];

/** Does a map area hold every producing field – is "what the map shows" the whole world? */
export function isWorldView(box: Box | null | undefined): boolean {
  if (!box) return false;
  const [w, s, e, n] = box;
  const [fw, fs, fe, fn] = FIELD_EXTENT;
  if (s > fs || n < fn) return false;
  if (e - w >= 360) return true;
  // the same area seen on another copy of the world
  const turn = Math.floor((fw - w) / 360) * 360;
  return w + turn <= fw && e + turn >= fe;
}

/**
 * The place of a map area. A map that shows the whole world is the world, with its official figures: the sum of the
 * fields must not stand as a second, different number for it. `filtered`: the map shows only some countries.
 */
export function viewPlace(box: Box | undefined, filtered: boolean = false): Place {
  return !filtered && isWorldView(box) ? { where: 'world' } : { where: 'view', viewBox: box };
}

/**
 * The producing fields in a map area and their production, from the browse index: the same rows and the same sum as
 * the panel's, at every zoom (the tiles hold only the larger fields when zoomed out). `countries`: the map is limited
 * to them; `country`: the one in focus; `shares`: a company in focus, field id → its share (%).
 */
export function viewTotals(rows: BrowseRow[], box: Box, { countries = [], country = null, shares = null }: { countries?: string[]; country?: string | null; shares?: Record<string, number> | null } = {}): { producing: number; oe12: number } {
  let producing = 0, oe12 = 0;
  for (const r of placeRows(rows, { where: 'view', viewBox: box })) {
    if (country && r.country !== country) continue;
    if (countries.length && !countries.includes(r.country)) continue;
    const v = (Number(r.oe12) || 0) * (shares ? (shares[r.id] ?? 0) / 100 : 1);
    if (!(v > 0)) continue;
    producing++;
    oe12 += v;
  }
  return { producing, oe12 };
}

const num = (v: number, digits: number) => v.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** "103.6 Mb/d", "620 kb/d" */
export const oilText = (kbd: number): string => (kbd >= 1000 ? `${num(kbd / 1000, 1)} Mb/d` : `${num(kbd, kbd < 10 ? 1 : 0)} kb/d`);
/** "4,270 bcm/yr" */
export const gasText = (bcm: number): string => `${num(bcm, bcm < 10 ? 1 : 0)} bcm/yr`;

// Oil and gas production is written in one of these three ways everywhere: app, map, link previews. (The map's own field
// labels are a MapLibre expression: productionCore productionText.)
/** kboe/d without the unit, where a heading gives it: "1,907", "339", "4.3" */
export const oeNumber = (kboed: number): string => (kboed > 0 && kboed < 0.05 ? '<0.1' : num(kboed, kboed > 0 && kboed < 9.95 ? 1 : 0));
/** A row of a list, always in kboe/d: "3.3 Mboe/d" above "339 kboe/d" would read as the smaller one. */
export const oeRow = (kboed: number): string => `${oeNumber(kboed)} kboe/d`;
/** A figure on its own: "167 Mboe/d", "11.5 Mboe/d", "1.0 Mboe/d", "745 kboe/d" */
export const oeText = (kboed: number): string => (kboed >= 999.5 ? `${num(kboed / 1000, kboed >= 99950 ? 0 : 1)} Mboe/d` : oeRow(kboed));

/** How the fields' sum compares with the official total: " – 97 % of the official 33 Mboe/d of crude, condensate and gas" */
export function coverageText(fieldKboed: number, stats: OfficialProduction | null): string {
  const cover = stats && fieldCoverage(fieldKboed, stats.fieldBasisKboed);
  if (!cover) return '';
  const official = `the official ${oeText(stats.fieldBasisKboed)} of crude, condensate and gas`;
  return cover.above ? ` – ${cover.pct} % of ${official}, so the field numbers are too high here (estimates from other years, gas before processing)` : ` – ${cover.pct} % of ${official}`;
}

/** Country code → its fields' sum as a ratio of the official production (`official`: code → kboe/d, like for like). */
export function countryRatios(rows: BrowseRow[], official: Map<string, number>): Map<string, number> {
  const sum = new Map();
  for (const r of rows) if (r.country && Number(r.oe12) > 0) sum.set(r.country, (sum.get(r.country) ?? 0) + Number(r.oe12) * KBOED_PER_BCM);
  const out = new Map();
  for (const [code, v] of sum) {
    const own = official.get(code) ?? 0;
    if (own > 0) out.set(code, v / own);
  }
  return out;
}

/**
 * The check on a place without official figures of its own (a map area, a basin): the countries behind at least
 * `minShare` of its production whose fields add up to more than `tolerance` off the official national figure.
 */
export function deviatingCountries(fields: BrowseRow[], ratios: Map<string, number>, { minShare = 0.05, tolerance = 0.2, max = 4 }: { minShare?: number; tolerance?: number; max?: number } = {}): { code: string; pct: number }[] {
  const by = new Map();
  let total = 0;
  for (const f of fields) {
    const v = Number(f.oe12) || 0;
    if (!(v > 0) || !f.country) continue;
    by.set(f.country, (by.get(f.country) ?? 0) + v);
    total += v;
  }
  return [...by]
    .filter(([code, v]) => v / total >= minShare && Math.abs((ratios.get(code) ?? 1) - 1) > tolerance)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([code]) => ({ code, pct: Math.round(((ratios.get(code) ?? 1) - 1) * 100) }));
}

/** "Against official national figures the field numbers are high for Iran (+29 %) and low for Canada (−38 %)." */
export function deviationText(list: { code: string; pct: number }[], countryName: (code: string) => string): string {
  if (!list.length) return '';
  const names = (l: { code: string; pct: number }[]) => l.map((x) => `${countryName(x.code)} (${x.pct > 0 ? '+' : '−'}${Math.abs(x.pct)} %)`).join(', ');
  const high = list.filter((x) => x.pct > 0), low = list.filter((x) => x.pct < 0);
  return `Against official national figures the field numbers are ${[high.length && `high for ${names(high)}`, low.length && `low for ${names(low)}`].filter(Boolean).join(' and ')}.`;
}
