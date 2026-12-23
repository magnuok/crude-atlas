/**
 * CO₂ per oil and gas site (scripts/fetch-site-emissions.mjs): how the sites take the place of Climate TRACE's estimates in
 * the tiles, which fields, platforms and plants show a site's figures, and how a figure is written.
 * Shared by scripts/build-tiles.mjs, the app and the node tests.
 */

/** Mt CO₂ per year; null = no figure */
type Series = { from: number; vols: (number | null)[] };

/** The layer source of the sites (`src` in tiles and lookup); Climate TRACE's estimates have "emissions" */
export const SITE_SOURCE = 'site-emissions';

export interface SiteEmission extends Series {
  id: string;
  name: string;
  country: string;
  /** false: the source has modelled its figure for `year` */
  reported: boolean;
  /** years the source has wholly or partly modelled */
  modelled?: number[];
  /** the country's latest year with figures, and the site's figure for it (0 when it has none) */
  year: number;
  latest: number;
  /** completes "Covers …" */
  covers?: string;
  /** atlas object with the full figures: a field, the main platform or a plant */
  on?: string;
  /** others the figure covers */
  also?: string[];
  /** the only platforms of the field `on` it covers */
  platforms?: string[];
  credit: string;
  url: string;
  /** what Climate TRACE estimates for the same plant (Mt CO₂e) */
  estimate?: { mt: number; year: number };
}

/** What a field, platform or plant shows of a site: everything on the main object, a line with a link elsewhere. */
export interface Co2Line {
  id: string;
  name: string;
  /** the object with the full figures */
  on?: string;
  value: number;
  year: number;
  estimated?: true;
  main?: undefined;
}
export type Co2Main = SiteEmission & { main: true };
export type Co2 = Co2Line | Co2Main;

/** The last year with a figure */
export function lastFigure({ from, vols }: Series): { value: number; year: number } | null {
  for (let i = vols.length - 1; i >= 0; i--) if (vols[i] != null) return { value: vols[i] as number, year: from + i };
  return null;
}

/** 1.485 → "1.5 Mt", 0.552 → "552 kt", 0.0043 → "4.3 kt" */
export function co2Text(mt: number): string {
  const kt = mt * 1000;
  if (kt >= 999.5) return `${mt.toFixed(1)} Mt`;
  if (kt === 0) return '0 kt';
  if (kt < 0.1) return '<0.1 kt';
  return `${kt >= 9.95 ? Math.round(kt) : kt.toFixed(1)} kt`;
}

/** A site without a figure above 0 for its latest year has no circle; its fact boxes keep the years before. */
export const onTheMap = (p: { reported?: unknown; latest?: unknown }) => p.reported == null || Number(p.latest) > 0;

type Feature = { properties: Record<string, any> };
/**
 * Climate TRACE's estimates and the reported sites of a region together. A country with sites loses its basins, and each
 * refinery a site `replaces`; the rest stays. For saved links: `aliases`, id of a replaced refinery → its site, and `gone`, the basins.
 */
export function mergeEmissions<E extends Feature, S extends Feature>(estimates: E[], sites: S[]): { features: (E | S)[]; aliases: Map<string, string>; gone: E[] } {
  const countries = new Set(sites.map((f) => f.properties.country));
  const byId = new Map(estimates.map((f) => [f.properties.id as string, f.properties]));
  const aliases = new Map<string, string>();
  const mine = sites.map((f) => {
    const { replaces = [], ...properties } = f.properties;
    for (const id of replaces) aliases.set(id, properties.id);
    const old = replaces.map((id: string) => byId.get(id)).find(Boolean);
    const last = old?.latest > 0 ? lastFigure(old) : null;
    return { ...f, properties: { ...properties, ...(last ? { estimate: { mt: old.latest, year: last.year } } : {}) } };
  });
  const gone = estimates.filter(({ properties: p }) => p.basin && countries.has(p.country));
  const kept = estimates.filter((f) => !aliases.has(f.properties.id) && !gone.includes(f));
  return { features: [...kept, ...mine], aliases, gone };
}

/** Facilities of a field that burn nothing */
const NO_CO2 = new Set(['wind', 'landfall']);

/** Object id → what it shows. `facilities`: those of the regions with sites, with the id of the field they belong to. */
export function co2ByObject(sites: SiteEmission[], facilities: { id: string; field?: string | null; active: boolean; surface: boolean; category?: string }[]): Map<string, Co2[]> {
  const out = new Map<string, Co2[]>();
  const add = (id: string, entry: Co2) => {
    const list = out.get(id) ?? [];
    if (!list.some((c) => c.id === entry.id)) out.set(id, [...list, entry]);
  };
  const emits = facilities.filter((f) => f.active && f.surface && !NO_CO2.has(f.category ?? ''));
  const fieldOf = new Map(facilities.map((f) => [f.id, f.field]));
  for (const site of sites) {
    const last = lastFigure(site);
    if (!site.on || !last) continue;
    const line: Co2Line = { id: site.id, name: site.name, on: site.on, ...last, ...(site.modelled?.includes(last.year) ? { estimated: true as const } : {}) };
    add(site.on, { ...site, main: true });
    const also = site.also ?? [];
    for (const id of also) add(id, line);
    const covered = new Set([site.on, ...also]);
    if (site.platforms) for (const id of site.platforms) add(id, line);
    // a figure per field: its platforms point to the field; a figure per platform: the field points to the platform
    else for (const f of emits) if (f.field && covered.has(f.field)) add(f.id, line);
    for (const id of covered) { const field = fieldOf.get(id); if (field) add(field, line); }
  }
  return out;
}

// --- the fact box ------------------------------------------------------------------------------------

/** A row per year from the first figure to the country's latest year; null = no figure, never 0. */
export function co2Rows({ from, vols, year }: Series & { year: number }): { year: string; v: number | null }[] {
  return Array.from({ length: Math.max(vols.length, year - from + 1) }, (_, i) => ({ year: String(from + i), v: vols[i] ?? null }));
}

/** One unit for a whole chart */
export const co2Unit = (vols: (number | null)[]): 'kt' | 'Mt' => (vols.some((v) => (v ?? 0) >= 1) ? 'Mt' : 'kt');

/** Per cent from the year before the last figure; null when that year has none, or 0 */
export function co2Change(site: Series): number | null {
  const last = lastFigure(site);
  const before = last ? site.vols[last.year - site.from - 1] : null;
  return last && before ? ((last.value - before) / before) * 100 : null;
}

/** [2021, 2023, 2024] → "2021 and 2023–2024" */
function yearsText(years: number[]): string {
  const runs: [number, number][] = [];
  for (const y of [...years].sort((a, b) => a - b)) {
    const run = runs.at(-1);
    if (run && run[1] === y - 1) run[1] = y;
    else runs.push([y, y]);
  }
  const parts = runs.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join('');
}

/** Who says so and what the figures cover, then what else there is to know, a sentence or paragraph each. */
export function co2Notes(site: SiteEmission): string[] {
  const { modelled = [], covers, estimate, year } = site;
  const figures = site.vols.filter((v) => v != null).length;
  // operators' reports to the EU register are verified by a third party; the UK inventory does not say so of its own
  const who = !modelled.length && site.reported === false ? `The UK inventory estimates the figure for ${year}, wholly or partly.` // the tiles do not say which years
    : !modelled.length ? `Reported by the operator${site.country === 'UK' ? '' : ' and checked'}.`
    : modelled.length >= figures ? `The UK inventory estimates the figures for ${yearsText(modelled)}, wholly or partly.`
      : `Reported by the operator, except for ${yearsText(modelled)}, which the UK inventory estimates wholly or partly.`;
  const last = lastFigure(site);
  return [
    `${who} CO₂ only, without methane.${covers ? ` Covers ${covers}.` : ''}`,
    ...(last && last.year < year ? [`No figure for ${year}.`] : []),
    ...(estimate ? [`Climate TRACE’s estimate for ${estimate.year} is ${estimate.mt.toFixed(1)} Mt CO₂e, with methane.`] : []),
  ];
}
