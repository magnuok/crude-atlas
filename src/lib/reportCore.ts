/**
 * The country report: a country's fields in numbers (browse index rows) and its production history
 * (history.json). Pure functions – the page is src/components/CountryReport.tsx.
 */

import { ISO3 } from '../../shared/iso3166.mjs';
import { gasText, oilText } from '../../shared/placeCore.ts';
import type { Company } from '../types';
import type { BrowseRow } from '../../shared/browseCore.ts';
import type { OfficialProduction } from '../../shared/placeCore.ts';

export type ReportField = BrowseRow & { share: number };

export interface ReportShare {
  v: number;
  share: number;
  fields: number;
}

export interface CountryReport {
  /** production of the producing fields, MSm³ o.e. last 12 months */
  total: number;
  producing: number;
  notProducing: number;
  /** producing fields, largest first */
  fields: ReportField[];
  operators: (ReportShare & { name: string })[];
  basins: (ReportShare & { id: string })[];
  countries: (ReportShare & { code: string })[];
  /** producing fields by start year */
  oldest: BrowseRow | null;
  newest: BrowseRow | null;
  /** producing fields that started in the last 5 years, newest first */
  recent: BrowseRow[];
  latestDiscovery: BrowseRow | null;
}

export interface HistoryRow {
  year: number;
  oil: number;
  gas: number;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

/** Sum `oe12` by a key of the producing fields, largest first, with each one's share of `total`. */
function rankBy(producing: BrowseRow[], key: 'op' | 'basin' | 'country', total: number) {
  const m = new Map<string, { v: number; fields: number }>();
  for (const f of producing) {
    const k = f[key];
    if (!k) continue;
    const e = m.get(k) ?? { v: 0, fields: 0 };
    e.v += Number(f.oe12);
    e.fields += 1;
    m.set(k, e);
  }
  return [...m].map(([k, e]) => ({ k, v: e.v, fields: e.fields, share: total > 0 ? e.v / total : 0 })).sort((a, b) => b.v - a.v || String(a.k).localeCompare(String(b.k)));
}

/**
 * @param fields the country's fields (browse rows: id, name, basin, op, oe12, start, disc …)
 * @param discoveries the country's discoveries (browse rows with disc)
 * @param opts.year this year – "recent" is a start in the last 5 years
 */
export function countryReport(fields: BrowseRow[], discoveries: BrowseRow[], { year }: { year: number }): CountryReport {
  const producing = fields.filter((f) => Number(f.oe12) > 0).sort((a, b) => b.oe12 - a.oe12);
  const total = producing.reduce((s, f) => s + Number(f.oe12), 0);
  const share = (v: number) => (total > 0 ? v / total : 0);
  const started = producing.filter((f) => num(f.start) != null);
  const byStart = [...started].sort((a, b) => a.start - b.start || b.oe12 - a.oe12);
  const found = [...fields, ...discoveries].filter((f) => num(f.disc) != null);
  const latestDiscovery = found.length ? found.reduce((a, b) => (b.disc > a.disc ? b : a)) : null;
  return {
    total,
    producing: producing.length,
    notProducing: fields.length - producing.length,
    fields: producing.map((f) => ({ ...f, share: share(Number(f.oe12)) })),
    operators: rankBy(producing, 'op', total).map(({ k, ...e }) => ({ name: k, ...e })),
    basins: rankBy(producing, 'basin', total).map(({ k, ...e }) => ({ id: k, ...e })),
    countries: rankBy(producing, 'country', total).map(({ k, ...e }) => ({ code: k, ...e })),
    oldest: byStart[0] ?? null,
    newest: byStart.length ? byStart.reduce((a, b) => (b.start > a.start ? b : a)) : null,
    recent: started.filter((f) => f.start > year - 5).sort((a, b) => b.start - a.start || b.oe12 - a.oe12),
    latestDiscovery,
  };
}

/** What a report is about: `NO` (a country, ISO2) or `b:<basin id>`; null for anything else. */
export function parseReportKey(key: string | null | undefined): { kind: 'country' | 'basin'; id: string } | null {
  if (typeof key !== 'string') return null;
  if (/^[A-Z]{2}$/.test(key)) return { kind: 'country', id: key };
  const m = /^b:([a-z0-9-]+)$/.exec(key);
  return m ? { kind: 'basin', id: m[1] } : null;
}

/** Kosovo has no ISO code: the EIA, whose codes the country files use, writes XKS */
const ISO3_OF: Record<string, string> = { ...ISO3, XK: 'XKS' };
const ISO2_OF = new Map(Object.entries(ISO3_OF).map(([iso2, iso3]) => [iso3, iso2])).set('GBR', 'UK');
/** The code the country files use (countries.json, country-emissions.json) of a report's country, and back. */
export const iso3Of = (iso2: string): string | undefined => ISO3_OF[iso2];
export const iso2Of = (iso3: string): string | undefined => ISO2_OF.get(iso3);

/** A history series as yearly rows from its first year with oil or gas. */
export function historyOf(series: { from: number; oil: (number | null)[]; gas: (number | null)[] } | null | undefined): HistoryRow[] {
  if (!series) return [];
  const rows = [];
  for (let i = 0; i < Math.max(series.oil.length, series.gas.length); i++) {
    const oil = num(series.oil[i]) ?? 0;
    const gas = num(series.gas[i]) ?? 0;
    if (!rows.length && oil <= 0 && gas <= 0) continue;
    rows.push({ year: series.from + i, oil, gas });
  }
  return rows;
}

/** The year with the most oil and gas together, in TWh. */
export function peakYear(rows: HistoryRow[]): { year: number; twh: number } | null {
  let best = null;
  for (const r of rows) if (!best || r.oil + r.gas > best.twh) best = { year: r.year, twh: r.oil + r.gas };
  return best;
}

const kboe = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} Mboe/d` : `${v < 10 ? v.toFixed(1) : Math.round(v)} kboe/d`);

/**
 * The report's opening sentence. With the country's official production (placeCore officialProduction) that is what it
 * "produces": the fields' sum is an estimate that can be far off (Angola's is twice the official figure).
 */
export function reportLead(name: string, report: CountryReport, kboed: number, official: OfficialProduction | null = null): string {
  const made = [official?.oilKbd != null && `${oilText(official.oilKbd)} of oil`, official?.gasBcm != null && `${gasText(official.gasBcm)} of gas`].filter(Boolean).join(' and ');
  if (!report.producing) return made ? `${name} produces ${made}. The data has no producing fields there.` : `${name} has no producing fields in the data.`;
  const n = report.producing;
  const fields = `${n.toLocaleString('en')} producing field${n === 1 ? '' : 's'}`;
  let s = made ? `${name} produces ${made}. The data has ${fields} there: ${report.fields[0].name} is the largest` : `${name} produces about ${kboe(kboed)} of oil and gas from ${fields} in the data. ${report.fields[0].name} is the largest`;
  // the main operator, when it runs a real part of it (operators are missing where the data is estimated)
  const op = report.operators[0];
  if (op && op.share >= 0.2) s += `, and ${op.name} operates ${Math.round(op.share * 100)} % of the production`;
  return `${s}.`;
}

/** Where a company produces: its equity production per country (`countryOf`: field id → code), largest first. */
export function companyCountries(company: Company, countryOf: Map<string, string>): (ReportShare & { code: string })[] {
  const m = new Map();
  let total = 0;
  for (const f of company.fields) {
    const code = countryOf.get(f.id);
    const v = (f.oe12 * (f.share ?? 0)) / 100;
    if (!code || !(v > 0)) continue;
    const e = m.get(code) ?? { code, v: 0, fields: 0 };
    e.v += v;
    e.fields += 1;
    total += v;
    m.set(code, e);
  }
  return [...m.values()].map((e) => ({ ...e, share: e.v / total })).sort((a, b) => b.v - a.v || a.code.localeCompare(b.code));
}
