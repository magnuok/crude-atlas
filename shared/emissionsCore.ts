/**
 * The headline figures of the Emissions lens. Shared with scripts/build-tiles.mjs and the node tests.
 *
 * The tiles hold only the largest sources when zoomed out, and only those on the screen: their sum was 42 bcm of
 * flared gas for "the world" on a desktop, 35 on a phone and 165 in the data. The world's figure therefore comes from
 * the tile index (`totals`); a part of the map says that it counts the larger sources until all of them are drawn.
 */

export interface EmissionFigure { value: number; scope: 'world' | 'larger' | 'all' }

/** From here on the map is "In view" instead of "The world" */
export const WORLD_UNTIL: number = 2.5;
/** Every flaring site and emission source is in the tiles from here (`RANKED` in scripts/build-tiles.mjs) */
export const ALL_SOURCES_FROM: number = 7;

/**
 * `shown` = the sum of the sources in the loaded tiles within the view, `total` = the whole data (absent in data built
 * before the totals), `focused` = the view counts one country only. scope: 'world' the whole data, 'larger' only the
 * larger sources in view, 'all' everything in view.
 */
export function emissionFigure({ zoom, focused, shown, total }: { zoom: number; focused: boolean; shown: number; total?: number }): EmissionFigure {
  if (zoom < WORLD_UNTIL && !focused && total != null && total > 0) return { value: total, scope: 'world' };
  return { value: shown, scope: zoom < ALL_SOURCES_FROM ? 'larger' : 'all' };
}

/** Adds up the latest year of the flaring sites (million m³) and emission sources (Mt CO₂e) while the tiles are built. */
export function latestTotals(): { add(layer: string, p: { id?: unknown; latest?: unknown }): void; sums(): { flares: number; emissions: number } } {
  const sums = { flares: 0, emissions: 0 };
  const seen = new Set();
  return {
    add(layer, p) {
      const k = `${layer}|${p.id}`;
      if (!(layer in sums) || seen.has(k)) return;
      seen.add(k);
      sums[layer as keyof typeof sums] += Math.max(0, Number(p.latest) || 0);
    },
    sums: () => ({ flares: Math.round(sums.flares * 10) / 10, emissions: Math.round(sums.emissions * 10) / 10 }),
  };
}

/** The panel's total (Mt): in kt below a million tonnes, and never 0 for a little; '–' for nothing at all. */
export function emittedTile(mt: number): { v: string; unit: 'kt' | 'Mt' } {
  if (!mt) return { v: '–', unit: 'Mt' };
  const inKt = mt < 0.9995, v = inKt ? mt * 1000 : mt;
  return { v: v < 0.1 ? '<0.1' : v.toLocaleString('en-GB', { maximumFractionDigits: v < 9.95 ? 1 : 0 }), unit: inKt ? 'kt' : 'Mt' };
}
