/**
 * Reads the sources of public/data/country-emissions.json (fetch-country-emissions.mjs): what a country emits by
 * burning oil and gas and by flaring (Global Carbon Project), and by producing them – as reported (OSPAR) and as
 * estimated (Climate TRACE). Plain functions, tested in countryEmissions.test.mjs.
 */
import { round } from './lib.mjs';

/** A number, or null for an empty cell and for the letters sources write instead ("NI", "NA", "ND"). */
const value = (v) => {
  if (v == null || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? round(n, 3) : null;
};

const FUELS = { oil: 'Oil', gas: 'Gas', flaring: 'Flaring' };
/** Three-letter codes that are no country: international aviation and shipping, the world */
const NO_COUNTRY = new Set(['XIA', 'XIS', 'WLD']);
/** Codes that differ from the EIA's, which countries.json uses */
const CODE_ALIAS = { KSV: 'XKS' };

/** @typedef {{ from: number, oil: (number|null)[], gas: (number|null)[], flaring: (number|null)[] }} Series */

/** Map<year, {oil, gas, flaring}> → { from, oil, gas, flaring }, from the first year with something in it; null without one. @returns {Series | null} */
function seriesOf(byYear) {
  const years = [...byYear].filter(([, v]) => Object.keys(FUELS).some((f) => v[f] > 0)).map(([y]) => y);
  if (!years.length) return null;
  const from = Math.min(...years), to = Math.max(...byYear.keys());
  const all = Array.from({ length: to - from + 1 }, (_, i) => byYear.get(from + i));
  const of = (f) => all.map((v) => v?.[f] ?? null);
  return { from, oil: of('oil'), gas: of('gas'), flaring: of('flaring') };
}

/** Global Carbon Project, "…_MtCO2_flat.csv" (parsed, with its header): Mt CO₂ a year of the world and per country (ISO3). @param {string[][]} csv */
export function readBurning(csv) {
  const [header, ...rows] = csv;
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Global Carbon Project: no column "${name}" – format changed? (${header.join(', ')})`);
    return i;
  };
  const at = { name: col('Country'), code: col('ISO 3166-1 alpha-3'), year: col('Year') };
  const fuels = Object.entries(FUELS).map(([f, name]) => [f, col(name)]);
  const places = new Map();
  for (const r of rows) {
    const code = r[at.code], year = Number(r[at.year]);
    if (!/^[A-Z]{3}$/.test(code ?? '') || !Number.isInteger(year)) continue;
    if (!places.has(code)) places.set(code, { name: r[at.name], byYear: new Map() });
    places.get(code).byYear.set(year, Object.fromEntries(fuels.map(([f, i]) => [f, value(r[i])])));
  }
  const world = places.has('WLD') ? seriesOf(places.get('WLD').byYear) : null;
  if (!world) throw new Error('Global Carbon Project: no world total (WLD) – format changed?');
  const countries = new Map();
  for (const [code, { name, byYear }] of places) {
    const series = NO_COUNTRY.has(code) ? null : seriesOf(byYear);
    if (series) countries.set(CODE_ALIAS[code] ?? code, { name, ...series });
  }
  return { world, countries };
}

/** The countries whose reported offshore emissions stand for their production (Germany's, Ireland's and Spain's are next to nothing) */
const OSPAR_COUNTRIES = { Norway: 'NOR', 'United Kingdom': 'GBR', Denmark: 'DNK', Netherlands: 'NLD' };
const OSPAR_BLOCKS = { co2: 'CO2 (in million of tonnes)', ch4: 'CH4 (in thousand of tonnes)' };

/** OSPAR's "Table 6: Emissions to air" (sheet PtBTb6): one block per gas, a row per country, a column per year. CO₂ in Mt, methane in kt. */
export function readOspar(rows) {
  /** @type {Map<string, { from: number, co2: (number|null)[], ch4: (number|null)[] }>} */
  const out = new Map(Object.values(OSPAR_COUNTRIES).map((code) => [code, { from: 0, co2: [], ch4: [] }]));
  let years = null;
  for (const [gas, title] of Object.entries(OSPAR_BLOCKS)) {
    const start = rows.findIndex((r) => String(r[0] ?? '').trim() === title);
    if (start < 0) throw new Error(`OSPAR: no block "${title}" – format changed?`);
    const head = rows[start + 1] ?? [];
    const found = head.slice(1).filter((y) => Number.isInteger(y));
    if (head[0] !== 'Country' || !found.length) throw new Error(`OSPAR: no years under "${title}" – format changed?`);
    if (years && years.join() !== found.join()) throw new Error(`OSPAR: "${title}" has other years than CO2 – format changed?`);
    years = found;
    const length = rows.slice(start).findIndex((r) => r[0] == null || r[0] === '');
    const block = rows.slice(start, length < 0 ? undefined : start + length);
    for (const [name, code] of Object.entries(OSPAR_COUNTRIES)) {
      const row = block.find((r) => r[0] === name);
      if (!row) throw new Error(`OSPAR: no ${name} under "${title}" – format changed?`);
      Object.assign(out.get(code), { from: years[0], [gas]: years.map((_, i) => value(row[i + 1])) });
    }
  }
  return out;
}

/** Climate TRACE `/rankings/countries` (tonnes): Mt per country (ISO3). */
export function readRankings(json) {
  const rows = json?.rankings ?? [];
  if (!rows.length) throw new Error('Climate TRACE: no countries in the answer – API changed?');
  return new Map(rows.map((r) => [r.country, value(r.emissionsQuantity / 1e6)]));
}

/**
 * The newest year Climate TRACE has all of. It runs some months behind and answers for an unfinished year with the
 * months it has, unmarked: only a year with a December counts.
 * @param {(year: number) => Promise<any>} december the answer for December of that year
 */
export async function lastFullYear(december, newest, oldest) {
  for (let year = newest; year >= oldest; year--) {
    const json = await december(year);
    if (json?.rankings === undefined) throw new Error('Climate TRACE: no rankings in the answer – API changed?');
    if (json.rankings?.length) return year;
  }
  throw new Error(`Climate TRACE: no full year from ${oldest} to ${newest}`);
}

const MIN_COUNTRIES = 180;
/** What the world's latest year can plausibly be, Mt CO₂ */
const WORLD_RANGE = { oil: [9000, 16000], gas: [6000, 11000], flaring: [200, 900] };

/** Why the file cannot be right (a changed unit, half a download); empty when it can. */
export function emissionsProblems({ world, countries }) {
  const problems = [];
  if (countries.length < MIN_COUNTRIES) problems.push(`only ${countries.length} countries`);
  for (const [f, [min, max]] of Object.entries(WORLD_RANGE)) {
    const v = world[f].at(-1);
    if (!(v >= min && v <= max)) problems.push(`world ${f} ${v} Mt CO₂ (expected ${min}–${max})`);
  }
  return problems;
}
