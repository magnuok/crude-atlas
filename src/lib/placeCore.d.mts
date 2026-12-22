import type { BrowseRow } from './browseCore.mjs';
import type { Company, CountryEnergy } from '../types';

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

export const REPORTED_REGIONS: string[];
export function officialProduction(e: CountryEnergy | null | undefined, world: CountryEnergy | null | undefined): OfficialProduction | null;
export function fieldCoverage(fieldKboed: number, officialKboed: number): { pct: number; above: boolean } | null;
export function placeRows<T extends BrowseRow>(rows: T[], place: Place | null): T[];
export function areaCountries(fields: BrowseRow[], box: [number, number, number, number]): AreaCountries;
export function placeLabel(place: Place | null, ctx: { countryName: (code: string) => string; basinName: (id: string) => string; area?: AreaCountries }): string;
export function dataBasis(regionIds: string[], sources: Record<string, string>): { kind: 'reported' | 'estimates' | 'mixed'; text: string };
export function reservesAvailable(fields: BrowseRow[]): boolean;
export function companiesInPlace(companies: Company[], fields: BrowseRow[] | null): CompanyInPlace[];
export type CompanyMetric = 'equity12' | 'operated12' | 'remainingNet';
export function metricsFor(where: string, fields: BrowseRow[] | null): CompanyMetric[];
type Box = [number, number, number, number];
export const FIELD_EXTENT: Box;
export function isWorldView(box: Box | null | undefined): boolean;
export function viewPlace(box: Box | undefined, filtered?: boolean): Place;
export function viewTotals(rows: BrowseRow[], box: Box, opts?: { countries?: string[]; country?: string | null; shares?: Record<string, number> | null }): { producing: number; oe12: number };
export function oilText(kbd: number): string;
export function gasText(bcm: number): string;
export function oeText(kboed: number): string;
export function coverageText(fieldKboed: number, stats: OfficialProduction | null): string;
export function countryRatios(rows: BrowseRow[], official: Map<string, number>): Map<string, number>;
export function deviatingCountries(fields: BrowseRow[], ratios: Map<string, number>, opts?: { minShare?: number; tolerance?: number; max?: number }): { code: string; pct: number }[];
export function deviationText(list: { code: string; pct: number }[], countryName: (code: string) => string): string;
