import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';

const WAITS = [300, 500, 800, 1200, 2000, 3000, 4000];

/**
 * Sets the data of a source and sees to it that its features can be found by a click or the pointer, not only seen.
 * MapLibre 5 draws a tile that is reloaded twice while it loads, but can lose its lookup table, or keep the one of the data
 * before (maplibre-gl-js #8064, fixed in version 6 – then a plain setData will do). Until the features found are the
 * ones just set, they are set again; a few times at most, since there may be none in view.
 * Returns how to stop looking.
 */
export function setFindableData(map: MLMap, sourceId: string, data: GeoJSON.FeatureCollection, key: string): () => void {
  const source = map.getSource(sourceId) as GeoJSONSource;
  const ids = new Set(data.features.map((f) => f.properties?.[key]));
  source.setData(data);
  let timer = 0;
  const look = (n: number) => {
    timer = window.setTimeout(() => {
      if (map.getSource(sourceId) !== source || foundAll()) return;
      source.setData(data);
      if (n + 1 < WAITS.length) look(n + 1);
    }, WAITS[n]);
  };
  const foundAll = () => {
    try {
      const found = map.querySourceFeatures(sourceId);
      return found.length > 0 && found.every((f) => ids.has(f.properties[key]));
    } catch {
      return false; // "Out of bounds": the table is empty
    }
  };
  if (ids.size) look(0);
  return () => window.clearTimeout(timer);
}
