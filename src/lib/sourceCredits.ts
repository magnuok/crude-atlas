import { REGIONS } from '../config/regions';
import type { DataSource, ManifestEntry } from '../types';
import { OWN_CREDITS, type Credit } from './creditsCore.ts';

export function creditsOf(source: DataSource, entry?: ManifestEntry): Credit[] {
  if (OWN_CREDITS[source.id]) return OWN_CREDITS[source.id];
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
