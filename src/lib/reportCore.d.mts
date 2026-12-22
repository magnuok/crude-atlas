import type { Company } from '../types';
import type { BrowseRow } from './browseCore.mjs';
import type { OfficialProduction } from './placeCore.mjs';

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
export function countryReport(fields: BrowseRow[], discoveries: BrowseRow[], opts: { year: number }): CountryReport;
export function historyOf(series: { from: number; oil: (number | null)[]; gas: (number | null)[] } | null | undefined): HistoryRow[];
export function peakYear(rows: HistoryRow[]): { year: number; twh: number } | null;
export function reportLead(name: string, report: CountryReport, kboed: number, official?: OfficialProduction | null): string;
export function companyCountries(company: Company, countryOf: Map<string, string>): (ReportShare & { code: string })[];
export function parseReportKey(key: string | null | undefined): { kind: 'country' | 'basin'; id: string } | null;
