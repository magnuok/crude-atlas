import type { BrowseRow } from './browseCore.mjs';
import type { Company } from '../types';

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

export const REPORTED_REGIONS: string[];
export function placeRows<T extends BrowseRow>(rows: T[], place: Place | null): T[];
export function areaCountries(fields: BrowseRow[], box: [number, number, number, number]): AreaCountries;
export function placeLabel(place: Place | null, ctx: { countryName: (code: string) => string; basinName: (id: string) => string; area?: AreaCountries }): string;
export function dataBasis(regionIds: string[], sources: Record<string, string>): { kind: 'reported' | 'estimates' | 'mixed'; text: string };
export function reservesAvailable(fields: BrowseRow[]): boolean;
export function companiesInPlace(companies: Company[], fields: BrowseRow[] | null): CompanyInPlace[];
export type CompanyMetric = 'equity12' | 'operated12' | 'remainingNet';
export function metricsFor(where: string, fields: BrowseRow[] | null): CompanyMetric[];
