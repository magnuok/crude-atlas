/**
 * CO₂ storage outside the North Sea: the London Register's projects → map features (a marker each, no area).
 *   Storing       CO₂ is put underground to stay there
 *   Oil recovery  CO₂ is pumped into an oil field to get more oil out
 * Which projects belong in an oil and gas atlas, and what the register leaves out, is in scripts/storageProjects.mjs.
 * Pure function (tests in scripts/storageRegister.test.mjs); scripts/fetch-storage.mjs downloads and reads the file.
 */
import { feature } from './lib.mjs';
import { LEFT_OUT, PROJECTS } from './storageProjects.mjs';

export const REGISTER_CREDIT = 'London Register of Subsurface CO₂ Storage';

const STAGE = { 'Geological Storage': 'Storing', 'Geological Storage with Oil Recovery': 'Oil recovery' };
/** What a figure measures. Left empty it says nothing, except for pure storage: what went down stays. */
const MEASURE = { net_stored: 'net', program_net: 'net', gross_injected: 'gross', co2_received: 'gross' };
const measureOf = (y, stage) => (y.basis == null && stage === 'Storing' ? 'net' : MEASURE[y.basis] ?? 'unknown');
/** A project's latest figure may be this many years old before someone should look at it */
const MAX_AGE = 4;
/** Projects without a figure since then are not shown (docs/superpowers/specs/2026-12-24-world-co2-storage-design.md) */
const ACTIVE_FROM = 2022;
/** The same figure this many years in a row is a capacity or a yearly size, not a measurement of each year */
const REPEATED = 3;
/** The years whose figure is one of a row of equal ones (a total spread evenly is not meant: that adds up) */
function repeatedYears(years) {
  const out = [];
  let run = [];
  for (const y of [...years, null]) {
    const before = run.at(-1);
    if (before && y && y.mt === before.mt && y.year === before.year + 1) { run.push(y); continue; }
    if (run.length >= REPEATED && run[0].mt > 0) out.push(...run.map((r) => r.year));
    run = y ? [y] : [];
  }
  return out;
}
const round = (v) => Math.round(v * 1e6) / 1e6;

/**
 * @param {{id: string, name: string, country: string, type: string, years: {year: number, mt: number, method: string, basis: string | null}[]}[]} rows
 * @param {{url: string, today?: string}} options `url`: the edition read
 */
export function register(rows, { url, today = new Date().toISOString() }) {
  const features = [], problems = [];
  const now = Number(today.slice(0, 4));
  const found = new Set(rows.map((r) => r.id));
  for (const [id, p] of Object.entries(PROJECTS)) if (!found.has(id)) problems.push(`${p.name} (${id}) is no longer in the register`);

  for (const { id, name, country, type, years: all } of rows) {
    // Norway has its regulator's own data (scripts/storageCore.mjs)
    if (country === 'Norway') continue;
    // the last of two figures for a year; none below zero
    const by = new Map(all.filter((y) => Number.isFinite(y.mt) && y.mt >= 0).map((y) => [y.year, { ...y, mt: round(y.mt) }]));
    const years = [...by.values()].sort((a, b) => a.year - b.year);
    const last = years.at(-1);
    const p = PROJECTS[id];
    if (!p) {
      const out = LEFT_OUT[id];
      if (!out) problems.push(`${name} (${id}, ${country}) is new: add it to scripts/storageProjects.mjs, shown or left out`);
      else if (out.ended && years.some((y) => y.year >= ACTIVE_FROM && y.mt > 0)) problems.push(`${name} (${id}) was left out as ended, but has a figure for ${last.year}`);
      continue;
    }
    const stage = STAGE[type];
    if (!stage) { problems.push(`${p.name} (${id}) has the type "${type}", which the atlas does not know`); continue; }
    if (!last) { problems.push(`${p.name} (${id}) has no figure`); continue; }
    if (now - Math.max(last.year, p.reviewed ?? 0) > MAX_AGE) problems.push(`${p.name} (${id}) has its latest figure for ${last.year}: is it still running?`);

    const seen = new Set(), twice = new Set();
    for (const y of all) { if (seen.has(y.year)) twice.add(y.year); seen.add(y.year); }
    if (twice.size) problems.push(`${p.name} (${id}) has more than one figure for ${[...twice].join(', ')}`);
    const below = all.filter((y) => y.mt < 0).map((y) => y.year);
    if (below.length) problems.push(`${p.name} (${id}) has a negative figure for ${below.join(', ')}`);

    const from = years[0].year;
    const { place, from: origin, reviewed, at, evenly = [], ...shown } = p;
    const isSpread = (y) => y.method === 'cumulative_distributed' || (y.year >= evenly[0] && y.year <= evenly[1]);
    const spread = years.filter(isSpread).map((y) => y.year);
    const repeated = repeatedYears(years.filter((y) => !isSpread(y)));
    const typical = repeated.includes(last.year);
    features.push(feature({ type: 'Point', coordinates: at }, {
      kind: 'storage', stage, ...shown, at, origin,
      latest: round(last.mt), year: last.year,
      since: String((years.find((y) => y.mt > 0) ?? last).year),
      ...(typical ? { typical } : { total: round(years.reduce((sum, y) => sum + y.mt, 0)) }),
      years: { from, mt: Array.from({ length: last.year - from + 1 }, (_, i) => by.get(from + i)?.mt ?? null) },
      ...(spread.length ? { spread } : {}),
      ...(repeated.length ? { repeated } : {}),
      measure: measureOf(last, stage),
      ...(years.some((y) => y.mt > 0 && measureOf(y, stage) !== measureOf(last, stage)) ? { mixed: true } : {}),
      url, credit: REGISTER_CREDIT,
    }));
  }
  return { features, problems };
}
