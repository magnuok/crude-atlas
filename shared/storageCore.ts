import { co2Text } from './siteEmissionsCore.ts';

/**
 * CO₂ storage: the colour, stages and texts of the layer. Shared by the app, scripts/build-tiles.mjs and the node
 * tests (scripts/storageApp.test.mjs). The data comes from scripts/fetch-storage.mjs.
 */

/** Storage areas and CO₂ pipelines, everywhere (told apart from the other map colours, also when colour-blind) */
export const STORAGE_COLOR = '#0d9488';

/** 'Oil recovery': the CO₂ is pumped into an oil field to get more oil out */
export type StorageStage = 'Storing' | 'Oil recovery' | 'Permitted' | 'Exploring';
export const STAGES: StorageStage[] = ['Storing', 'Oil recovery', 'Permitted', 'Exploring'];

/** Where an area's marker sits (`at`), as a geometry for the tiles. */
export function storagePoint(p: { at?: unknown }): { type: 'Point'; coordinates: [number, number] } | null {
  const at = p.at;
  return Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? { type: 'Point', coordinates: [at[0], at[1]] } : null;
}

/** Words an area is found by besides its name: its licence number, its operator, the licence it is part of, its field or plant. */
export function storageAlso(p: { name?: unknown; licence?: unknown; operator?: unknown; part?: unknown; field?: unknown; plant?: unknown }): string {
  const nameOf = (v: unknown) => (v as { name?: string } | undefined)?.name;
  return [p.licence, p.operator, p.part, nameOf(p.field), nameOf(p.plant)].filter((v) => v && v !== p.name).join(' ');
}

/** A site in the Emissions panel's list. */
export interface StorageSite {
  id: string;
  name: string;
  region: string | null;
  country: string | null;
  stage: StorageStage;
  /** tonnes since `since` (monthly figures) */
  stored?: number;
  since?: string;
  /** Mt in `year`, the latest year with a figure (yearly figures) */
  latest?: number;
  year?: number;
  /** `latest` is a figure repeated year after year, not that year's */
  typical?: boolean;
  lon: number;
  lat: number;
}
type Point = { geometry: { type: string; coordinates?: unknown }; properties: Record<string, unknown> | null };

/** The list shows at most this many sites of a stage */
export const LIST_LIMIT = 10;
/** For the order in the list: Mt a year, or what is stored so far where that is published (Northern Lights, since August 2025) */
const amount = (s: StorageSite) => s.latest ?? (s.stored ?? 0) / 1e6;

/**
 * The sites in view: storing first, then oil recovery, then permitted, each with the most CO₂ on top. At most LIST_LIMIT of
 * each; `more` counts the others. Exploration areas are only counted.
 * Only the `country` in focus, and only the `countries` chosen in Layers (none: all).
 * `points` are those of the loaded map tiles, where one at a tile's edge comes twice.
 */
export function storageInView(points: Point[], { inView, country, countries = [] }: { inView: (lon: number, lat: number) => boolean; country: string | null; countries?: string[] }): { sites: StorageSite[]; more: number; exploring: number } {
  const seen = new Set<string>();
  const sites: StorageSite[] = [];
  let exploring = 0;
  for (const { geometry, properties } of points) {
    const p = properties ?? {};
    const id = String(p.id ?? '');
    if (!id || seen.has(id) || geometry.type !== 'Point') continue;
    seen.add(id);
    const [lon, lat] = geometry.coordinates as [number, number];
    if (!inView(lon, lat) || (country && p.country !== country) || (countries.length && !countries.includes(String(p.country)))) continue;
    if (p.stage !== 'Storing' && p.stage !== 'Oil recovery' && p.stage !== 'Permitted') { exploring++; continue; }
    sites.push({
      id, name: String(p.name ?? ''), region: p.region ? String(p.region) : null, country: p.country ? String(p.country) : null, stage: p.stage,
      ...(p.stored != null ? { stored: Number(p.stored) } : {}), ...(p.since ? { since: String(p.since) } : {}),
      ...(p.latest != null ? { latest: Number(p.latest), year: Number(p.year) } : {}), ...(p.typical ? { typical: true } : {}), lon, lat,
    });
  }
  sites.sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || amount(b) - amount(a) || a.name.localeCompare(b.name));
  const count: Partial<Record<StorageStage, number>> = {};
  const shown = sites.filter((s) => (count[s.stage] = (count[s.stage] ?? 0) + 1) <= LIST_LIMIT);
  return { sites: shown, more: sites.length - shown.length, exploring };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2019-01-11" → "11 January 2019", "2025-08" → "August 2025", "1996" stays. */
export function longDate(v: unknown): string | null {
  const m = /^(\d{4})(?:-(\d\d)(?:-(\d\d))?)?/.exec(String(v ?? ''));
  if (!m) return null;
  return [m[3] ? Number(m[3]) : '', m[2] ? MONTHS[Number(m[2]) - 1] : '', m[1]].filter(Boolean).join(' ');
}
/** "2025-08" → "Aug 2025" */
const shortMonth = (v: unknown) => longDate(v)?.replace(/([A-Z][a-z]{2})[a-z]+/, '$1') ?? '';

/** "1.3 Mt in 2024", "800 kt a year" (a repeated figure), "252,304 t since Aug 2025" (`short`: "252 kt"), or only "since 1996" where no tonnes are published. */
export function storedText(p: { stored?: unknown; since?: unknown; latest?: unknown; year?: unknown; typical?: unknown }, short = false): string {
  if (p.latest != null && p.year) return `${co2Text(Number(p.latest))} ${p.typical ? 'a year' : `in ${p.year}`}`;
  const tonnes = Number(p.stored) > 0 ? (short ? co2Text(Number(p.stored) / 1e6) : `${Number(p.stored).toLocaleString('en')} t`) : '';
  return [tonnes, p.since ? `since ${shortMonth(p.since)}` : ''].filter(Boolean).join(' ');
}

/** The chart's bars: tonnes a month; a month without a figure is null, not 0. */
export function storageMonths(months: { from: string; t: (number | null)[] } | undefined): { month: string; t: number | null }[] {
  if (!months) return [];
  const [y, m] = months.from.split('-').map(Number);
  return months.t.map((t, i) => {
    const n = y * 12 + m - 1 + i;
    return { month: shortMonth(`${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`), t };
  });
}

/** "Northern Lights (EL001)"; a name that already holds the licence number stays as it is. */
export function storageTitle(p: { name?: unknown; licence?: unknown }): string {
  const name = String(p.name ?? '');
  return p.licence && !name.includes(String(p.licence)) ? `${name} (${p.licence})` : name;
}

/** What a figure of oil recovery measures, in words (scripts/storageRegister.mjs). Storage has none: what goes down stays. */
export function measureText(p: { stage?: unknown; measure?: unknown; mixed?: unknown; says?: unknown; typical?: unknown }): string | null {
  if (p.stage !== 'Oil recovery') return null;
  const text = p.says ? String(p.says) : p.measure === 'net' ? 'The figure is the CO₂ that stayed underground.'
    : p.measure === 'gross' ? 'The figure is the CO₂ pumped down. The source does not say how much came back up with the oil.'
      : 'The source does not say whether all of it stayed underground.';
  return p.mixed ? `${text} Some earlier years measure something else${p.typical ? '' : ', so the total is a mix'}.` : text;
}

/** The heading of the yearly chart: what its bars are, where they are all the same thing */
export function yearsTitle(p: { stage?: unknown; measure?: unknown; mixed?: unknown; typical?: unknown }): string {
  if (p.stage !== 'Oil recovery') return 'Stored';
  if (p.mixed || p.typical) return 'Every year';
  return p.measure === 'net' ? 'Stayed underground' : p.measure === 'gross' ? 'Pumped into the field' : 'Every year';
}

/** "2016–2019, 2021 and 2024–2025" */
function yearList(years: number[]): string {
  const runs: [number, number][] = [];
  for (const y of years) {
    const run = runs.at(-1);
    if (run && y === run[1] + 1) run[1] = y;
    else runs.push([y, y]);
  }
  const names = runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
}

/** Which years are a published total spread evenly, or null: "The years 2016–2019 and 2021 are …" */
export function spreadText(years: number[] | undefined): string | null {
  if (!years?.length) return null;
  const list = yearList(years);
  return years.length > 1 ? `The years ${list} are worked out from published totals, spread evenly between them.` : `The year ${list} is worked out from published totals.`;
}

/** Which years have a figure the register repeats: a capacity or a yearly size (scripts/storageRegister.mjs) */
export function repeatedText(years: number[] | undefined): string | null {
  return years?.length ? `For the years ${yearList(years)} the register repeats a figure year after year. It was not measured each year.` : null;
}

/** Which years between the first and the last have no figure */
export function missingText(p: { years: { from: number; mt: (number | null)[] }; total?: number }): string | null {
  const gaps = p.years.mt.flatMap((mt, i) => (mt == null ? [p.years.from + i] : []));
  return gaps.length ? `There are no figures for ${yearList(gaps)}${p.total == null ? '' : '; the total leaves them out'}.` : null;
}

/** What Save and Share call it: "Share a link to this …" */
export function storageWhat(p: { stage?: unknown }): string {
  return p.stage === 'Oil recovery' ? 'oil recovery project' : p.stage === 'Exploring' ? 'CO₂ exploration area' : 'CO₂ storage site';
}
