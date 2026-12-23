/**
 * CO₂ storage: the colour, stages and texts of the layer. Shared by the app, scripts/build-tiles.mjs and the node
 * tests (scripts/storageApp.test.mjs). The data comes from scripts/fetch-storage.mjs.
 */

/** Storage areas and CO₂ pipelines, everywhere (told apart from the other map colours, also when colour-blind) */
export const STORAGE_COLOR = '#0d9488';

export type StorageStage = 'Storing' | 'Permitted' | 'Exploring';
export const STAGES: StorageStage[] = ['Storing', 'Permitted', 'Exploring'];

/** Where an area's marker sits (`at`), as a geometry for the tiles. */
export function storagePoint(p: { at?: unknown }): { type: 'Point'; coordinates: [number, number] } | null {
  const at = p.at;
  return Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? { type: 'Point', coordinates: [at[0], at[1]] } : null;
}

/** Words an area is found by besides its name: its licence number, its operator, the licence it is part of. */
export function storageAlso(p: { name?: unknown; licence?: unknown; operator?: unknown; part?: unknown }): string {
  return [p.licence !== p.name ? p.licence : '', p.operator, p.part].filter(Boolean).join(' ');
}

/** A site in the Emissions panel's list. */
export interface StorageSite {
  id: string;
  name: string;
  region: string | null;
  country: string | null;
  stage: StorageStage;
  stored?: number;
  since?: string;
  lon: number;
  lat: number;
}
type Point = { geometry: { type: string; coordinates?: unknown }; properties: Record<string, unknown> | null };

/**
 * The sites in view: storing first (the most stored on top), then permitted. Exploration areas are only counted.
 * Only the `country` in focus, and only the `countries` chosen in Layers (none: all).
 * `points` are those of the loaded map tiles, where one at a tile's edge comes twice.
 */
export function storageInView(points: Point[], { inView, country, countries = [] }: { inView: (lon: number, lat: number) => boolean; country: string | null; countries?: string[] }): { sites: StorageSite[]; exploring: number } {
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
    if (p.stage !== 'Storing' && p.stage !== 'Permitted') { exploring++; continue; }
    sites.push({
      id, name: String(p.name ?? ''), region: p.region ? String(p.region) : null, country: p.country ? String(p.country) : null, stage: p.stage,
      ...(p.stored != null ? { stored: Number(p.stored) } : {}), ...(p.since ? { since: String(p.since) } : {}), lon, lat,
    });
  }
  sites.sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || (b.stored ?? 0) - (a.stored ?? 0) || a.name.localeCompare(b.name));
  return { sites, exploring };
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

/** "252,304 t since Aug 2025", or only "since 1996" where no tonnes are published. */
export function storedText(p: { stored?: unknown; since?: unknown }): string {
  const tonnes = Number(p.stored) > 0 ? `${Number(p.stored).toLocaleString('en')} t` : '';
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
