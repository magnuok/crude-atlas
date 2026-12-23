import { co2Text } from '../../shared/siteEmissionsCore.ts';

/**
 * The circles of the emissions layer: area ∝ Mt in the latest year. Reported CO₂ is solid; estimates are fainter: single
 * refineries (Climate TRACE, and UK plants whose latest year is modelled), and faintest whole basins (production + transport).
 * Tests in scripts/siteEmissions.test.mjs.
 */
export const REPORTED_OPACITY = 0.75;
export const ESTIMATE_OPACITY = 0.35;
export const BASIN_OPACITY = 0.18;

export const emissionOpacity = ['case', ['to-boolean', ['get', 'basin']], BASIN_OPACITY, ['==', ['get', 'reported'], true], REPORTED_OPACITY, ESTIMATE_OPACITY];

const size = (min: number, k: number) => ['max', min, ['*', k, ['sqrt', ['coalesce', ['get', 'latest'], 0]]]];
/** Single sites grow faster than basins when zooming in: a platform emits a hundredth of a basin. */
const perKind = (basin: unknown, site: unknown) => ['case', ['to-boolean', ['get', 'basin']], basin, site];
export const emissionRadius = ['interpolate', ['linear'], ['zoom'],
  2, size(2, 1.8),
  6, perKind(size(3, 4), size(2.5, 9)),
  10, perKind(size(8, 11), size(4, 20)),
];

/** Second line of the hover label. */
export function emissionHover(p: Record<string, unknown>): string {
  const mt = Number(p.latest) || 0;
  if (p.reported != null) return `${p.reported ? 'Reported CO₂' : 'CO₂ (estimate)'} · ${co2Text(mt)} in ${p.year}`;
  const last = Number(p.from) + (Array.isArray(p.vols) ? p.vols.length : 1) - 1;
  return `${p.basin ? 'Basin' : 'Refinery'} emissions (estimate) · ${mt.toFixed(1)} Mt CO₂e in ${last}`;
}
