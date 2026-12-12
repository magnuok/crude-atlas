/**
 * Monthly production tables from the C-NLOER (Newfoundland & Labrador offshore regulator) PDFs –
 * "<Field> Field Monthly Production - <year>" and "Monthly Production Totals - <year>".
 * Text is extracted with poppler's `pdftotext -layout` (installed on GitHub's Ubuntu runners via apt).
 *
 * Layouts handled:
 *   - one reservoir: one row per month with the month name on the row
 *   - several reservoirs: one row per reservoir and a "Total" row per month; the month name sits on
 *     any of the rows (or a line of its own) – months are numbered by the order of the Total rows
 * Columns: oil m³ · oil bbl · gas 10³m³ · gas MMscf · water m³ · water bbl [· amendment date].
 * Thousands are separated by spaces ("1 478 225") or commas, so cells are split on runs of 2+ spaces.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export async function pdfText(file) {
  const { stdout } = await run('pdftotext', ['-layout', file, '-'], { maxBuffer: 32 << 20 });
  return stdout;
}

/** The six production numbers of a table row, or null (blank month, header, …). */
function numbers(line) {
  const cells = line.trim().split(/\s{2,}/);
  const nums = [];
  for (const c of cells) {
    if (/^\d{1,3}(?:[ ,]\d{3})*(?:\.\d+)?$|^\d+(?:\.\d+)?$/.test(c)) nums.push(Number(c.replace(/[ ,]/g, '')));
    else if (nums.length) break; // amendment date or notes after the numbers
  }
  if (nums.length < 6) return null;
  const [oilM3, oilBbl, gasE3m3, , waterM3] = nums.slice(-6);
  // sanity: bbl ≈ 6.29 × m³ (a mis-split cell breaks this)
  if (oilM3 > 1000 && Math.abs(oilBbl / oilM3 - 6.29) > 0.1) return null;
  return { oil: oilM3, gas: gasE3m3, water: waterM3 };
}

/**
 * @returns {{ title: string, year: number, months: Map<number, {oil:number, gas:number, water:number}> }}
 *   volumes in m³ (oil, water) and 10³ m³ (gas)
 */
export function parseProduction(text) {
  const title = text.match(/^\s*(.+?)\s+-\s+(\d{4})\s*$/m);
  if (!title) throw new Error('no "<title> - <year>" heading');
  const year = Number(title[2]);
  const body = text.slice(text.search(/Monthly Details/i) >= 0 ? text.search(/Monthly Details/i) : 0);
  let lines = body.split('\n');
  // the yearly summary ("Total - 2020") ends the monthly table
  const yearIdx = lines.findIndex((l) => /Total\s+-\s+\d{4}/.test(l));
  const months = new Map();
  const isTotal = (l) => /^\s+Total(\s{2,}|\s*$)/.test(l);
  const totals = lines.filter((l, i) => isTotal(l) && (yearIdx < 0 || i < yearIdx));
  if (totals.length) {
    // several reservoirs with a Total row per month: the n-th Total row is month n
    totals.slice(0, 12).forEach((l, i) => { const v = numbers(l.replace(/^\s+Total/, '')); if (v) months.set(i + 1, v); });
    return { title: title[1].trim(), year, months };
  }
  // one row per reservoir and month, the month name on the first row of each month: sum the rows. A
  // reservoir repeating within a month means the yearly summary has started.
  if (yearIdx >= 0) lines = lines.slice(0, yearIdx + 1);
  let month = 0, seen = new Set();
  for (const raw of lines) {
    const m = MONTHS.findIndex((n) => new RegExp(`\\b${n}\\b`, 'i').test(raw));
    let l = raw;
    if (m >= 0) { month = m + 1; seen = new Set(); l = raw.replace(new RegExp(`^.*?\\b${MONTHS[m]}\\b`, 'i'), ''); }
    else if (/Total\s+-\s+\d{4}/.test(raw)) break;
    if (!month) continue;
    const reservoir = l.trim().split(/\s{2,}/)[0];
    const v = numbers(l);
    if (!v) continue;
    if (m < 0 && seen.has(reservoir)) break;
    seen.add(reservoir);
    const e = months.get(month) ?? { oil: 0, gas: 0, water: 0 };
    months.set(month, { oil: e.oil + v.oil, gas: e.gas + v.gas, water: e.water + v.water });
  }
  return { title: title[1].trim(), year, months };
}
