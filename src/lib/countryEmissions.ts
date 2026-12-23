/**
 * What a country emits through oil and gas (country-emissions.json), as the country page, the country report and the
 * basin fact box show it. Burning (Mt CO₂) and producing (Mt CO₂e) overlap – gas burned on platforms, flaring – and are
 * never added together. A missing figure stays null.
 */
import type { CountryEmissions, CountryEmissionsFile, EmissionSeries, WorldFuel } from '../types';
import { fmt } from './format.ts';

/** Methane as CO₂e over 100 years (IPCC AR6, fossil) – the factor in Climate TRACE's totals, so that the two compare */
export const CH4_CO2E = 29.8;
/** Below this (Mt CO₂e) a country has no production emissions to speak of */
const MIN_PRODUCTION = 0.01;

export interface BurningRow { year: number; oil: number | null; gas: number | null; flaring: number | null }

/** One row per year, oldest first. */
export const burningRows = (s: EmissionSeries | null | undefined): BurningRow[] =>
  s ? s.oil.map((oil, i) => ({ year: s.from + i, oil, gas: s.gas[i] ?? null, flaring: s.flaring[i] ?? null })) : [];

/** The newest year with any figure. */
export const latestBurning = (s: EmissionSeries | null | undefined): BurningRow | null =>
  burningRows(s).filter((r) => r.oil != null || r.gas != null || r.flaring != null).at(-1) ?? null;

/** CO₂ of one fuel, or of all: oil, gas and flaring. */
export function burningSum(r: BurningRow, fuel: WorldFuel = 'total'): number | null {
  if (fuel !== 'total') return r[fuel];
  const known = [r.oil, r.gas, r.flaring].filter((v) => v != null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

/** The country's part (0–1) of the world's CO₂ from oil, gas and flaring in its newest year. */
export function worldShare(file: CountryEmissionsFile, c: CountryEmissions): number | null {
  const own = latestBurning(c);
  const world = own && burningRows(file.world).find((r) => r.year === own.year);
  const part = own && burningSum(own), whole = world && burningSum(world);
  return part != null && whole ? part / whole : null;
}

export interface ProductionEmissions {
  year: number;
  /** offshore only */
  reported: { co2e: number; co2: number; ch4Kt: number } | null;
  /** Climate TRACE, Mt CO₂e */
  estimate: number | null;
}

/** Emissions from producing oil and gas: what is reported with the estimate for the same year, else the newest estimate. */
export function productionEmissions(c: CountryEmissions): ProductionEmissions | null {
  const estimateOf = (year: number) => c.estimate?.co2e[year - c.estimate.from] ?? null;
  const row = reportedRows(c).filter((r) => r.co2 != null && r.ch4 != null).at(-1);
  if (row?.co2 != null && row.ch4 != null) {
    return { year: row.year, reported: { co2e: row.co2 + (row.ch4 / 1000) * CH4_CO2E, co2: row.co2, ch4Kt: row.ch4 }, estimate: estimateOf(row.year) };
  }
  const year = c.estimate?.co2e.map((v, i) => (v != null ? c.estimate!.from + i : 0)).filter(Boolean).at(-1);
  const estimate = year ? estimateOf(year) : null;
  return year && estimate != null && estimate >= MIN_PRODUCTION ? { year, reported: null, estimate } : null;
}

export const reportedRows = (c: CountryEmissions): { year: number; co2: number | null; ch4: number | null }[] =>
  c.reported ? c.reported.co2.map((co2, i) => ({ year: c.reported!.from + i, co2, ch4: c.reported!.ch4[i] ?? null })) : [];

/** Mt with decimals by size; something is never "0". */
export const mt = (v: number | null): string => (v != null && v > 0 && v < 0.005 ? '< 0.01' : fmt(v, v != null && v >= 100 ? 0 : v != null && v >= 1 ? 1 : 2));
/** An estimate, without decimals it does not have. */
export const estimateMt = (v: number | null): string => (v != null && v >= 10 ? fmt(v, 0) : mt(v));

/** The countries that report, by the map's codes (the atlas writes UK), as a sentence begins */
const REPORTING: Record<string, { code: string; name: string }> = {
  NO: { code: 'NOR', name: 'Norway' },
  UK: { code: 'GBR', name: 'The UK' },
  DK: { code: 'DNK', name: 'Denmark' },
  NL: { code: 'NLD', name: 'The Netherlands' },
};
export const reportsEmissions = (iso2: string): boolean => iso2 in REPORTING;

/** For the fact box of a Climate TRACE basin: what the basin's country reports itself. Null for any other country. */
export function reportedNote(file: CountryEmissionsFile, iso2: string): string | null {
  const who = REPORTING[iso2];
  const country = who && file.countries.find((c) => c.code === who.code);
  const p = country && productionEmissions(country);
  if (!p?.reported) return null;
  return `${who.name} reports ${mt(p.reported.co2e)} Mt CO₂e for all its offshore oil and gas in ${p.year} (OSPAR).${p.estimate != null ? ` Climate TRACE’s estimate for the country is ${estimateMt(p.estimate)} Mt.` : ''}`;
}
