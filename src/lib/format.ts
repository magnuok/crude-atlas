const nf = (d: number) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });

export function fmt(v: unknown, digits = 1): string {
  if (v == null || v === '' || (typeof v === 'number' && Number.isNaN(v))) return '–';
  if (typeof v === 'number') return nf(digits).format(v);
  return String(v);
}

/** A share (0–1) in per cent: "0.1 %", "12 %"; something is never "0 %". */
export const pct = (s: number) => (s > 0 && s < 0.001 ? '< 0.1 %' : `${fmt(s * 100, s < 0.01 ? 1 : 0)} %`);

import { niceText } from '../../shared/names.ts';
export { niceName, niceText, niceOperator, sameName } from '../../shared/names.ts';

/** Sentence-case shouty SODIR strings for tables: "IN SERVICE" → "In service", "FPSO" stays, empty → "–" */
export function nice(v: unknown): string {
  if (v == null || v === '') return '–';
  return niceText(v);
}

export function year(d: unknown): string {
  return typeof d === 'string' && d.length >= 4 ? d.slice(0, 4) : '–';
}

/** 1 Sm³ = 6.2898 bbl. Million Sm³ o.e. per period → thousand boe/day */
export const SM3_TO_BBL = 6.2898;
export function msm3ToKboed(msm3: number, days: number) {
  return (msm3 * 1e6 * SM3_TO_BBL) / days / 1000;
}
export function daysInMonth(t: string) {
  const [y, m] = t.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
