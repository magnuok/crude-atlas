import { DATA_BASE, DATA_URL } from '../config/regions';
import { createLoader } from './loadCore.ts';
import type { CompaniesFile, CountriesFile, CountryEmissionsFile, CountryOutlineProps, DataManifest, FieldDetail, HistoryFile, LivePrices, PricesFile, Summary, TradeFile } from '../types';

const load = createLoader();
const getJson = <T>(url: string) => load<T>(url, { cache: 'no-cache' });

/** Forget cached files (all, or those under `${DATA_BASE}/<prefix>`) after a snapshot was rebuilt. */
export function invalidateData(prefix?: string) {
  load.clear(prefix && `${DATA_BASE}/${prefix}`);
}

export const dataUrl = (region: string, file: string) => `${DATA_BASE}/${region}/${file}`;

export const loadSummary = (region: string) => getJson<Summary>(dataUrl(region, 'summary.json'));
export const loadFieldDetail = (region: string, npdid: number | string) => getJson<FieldDetail>(dataUrl(region, `fields/${npdid}.json`));
export const loadCompanies = (region: string) => getJson<CompaniesFile>(dataUrl(region, 'companies.json'));
export const loadCountries = () => getJson<CountriesFile>(`${DATA_BASE}/countries.json`);
export const loadCountryEmissions = () => getJson<CountryEmissionsFile>(`${DATA_BASE}/country-emissions.json`);
export const loadCountryOutlines = () =>
  getJson<GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, CountryOutlineProps>>(`${DATA_BASE}/countries.geojson`);
export const loadTrade = () => getJson<TradeFile>(`${DATA_BASE}/trade.json`);
export const loadHistory = () => getJson<HistoryFile>(`${DATA_BASE}/history.json`);
export const loadPrices = () => getJson<PricesFile>(`${DATA_BASE}/prices.json`);
/** Beside the versioned data, like the tankers: it changes every day. */
export const loadLivePrices = () => getJson<LivePrices>(`${DATA_URL ? `${DATA_URL}/live` : `${import.meta.env.BASE_URL}data/live`}/prices.json`);
/** Always fetched fresh – it is the one file that tells how old everything else is. */
export const loadManifest = () =>
  fetch(`${DATA_BASE}/manifest.json`, { cache: 'no-store' }).then((r) => (r.ok ? (r.json() as Promise<DataManifest>) : null)).catch(() => null);

/** Same slug as scripts/fetch-sodir.mjs → company id */
export const companySlug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
