import { REGIONS } from '../config/regions';
import type { DataSource, ManifestEntry } from '../types';

/** Who a data source comes from, its licence and where to find it – for "About the data". */
export interface Credit {
  name: string;
  url?: string;
  licence?: string;
}

const EIA: Credit = { name: 'U.S. EIA International Energy Statistics', url: 'https://www.eia.gov/international/data/world', licence: 'public domain' };

/** World energy sources: not regions, and their manifest entries carry no credit of their own. */
const WORLD: Record<string, Credit[]> = {
  countries: [EIA],
  'country-emissions': [
    { name: 'Global Carbon Project', url: 'https://zenodo.org/records/5569234', licence: 'CC BY 4.0' },
    { name: 'OSPAR Commission', url: 'https://odims.ospar.org/', licence: 'copyright waived' },
    { name: 'Climate TRACE', url: 'https://climatetrace.org/', licence: 'CC BY 4.0' },
  ],
  trade: [
    { name: 'Energy Institute Statistical Review of World Energy', url: 'https://www.energyinst.org/statistical-review' },
    { name: 'Natural Earth', url: 'https://www.naturalearthdata.com/', licence: 'public domain' },
  ],
  history: [EIA, { name: 'Our World in Data', url: 'https://ourworldindata.org/energy', licence: 'CC BY 4.0' }],
};

export function creditsOf(source: DataSource, entry?: ManifestEntry): Credit[] {
  if (WORLD[source.id]) return WORLD[source.id];
  const region = source.kind === 'region' ? REGIONS.find((r) => r.id === source.id) : undefined;
  if (region?.sourceShort) return [{ name: region.sourceShort, url: region.sourceUrl, licence: region.licence }, ...(region.moreCredits ?? [])];
  const name = entry?.attribution ?? source.attribution;
  const url = entry?.url ?? source.url;
  const licence = entry?.licence ?? source.licence;
  return name || url ? [{ name: name ?? source.label, url, licence }] : [];
}

/** "2026-09" → "Sep 2026"; a plain year stays as it is. */
export function fmtCutoff(cutoff: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(cutoff);
  if (!m) return cutoff;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)).toLocaleDateString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}
