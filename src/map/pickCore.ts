/** Which of the map features under a click is opened. Tests in scripts/storageApp.test.mjs. */

/** Click priority: points first, then lines, then polygons (small ones before what they lie in). */
export const INTERACTIVE_LAYERS = [
  // merged bubbles (only below zoom 7) first: a click zooms in until the platforms under them come apart
  'clusters-circle',
  'facilities-icon',
  'downstream-icon',
  'subsea-icon',
  // before the flares and emissions: their circles are larger, and stay clickable around the marker
  'storage-marker',
  'flaring-circle',
  'emissions-circle',
  'bubbles-circle',
  'wellbores-circle',
  'pipelines-line',
  'storage-pipes-line',
  // a storage site lies in a licence, often in the emptied field it uses
  'storage-sites-fill',
  'discoveries-fill',
  'fields-fill',
  'storage-exploring-fill',
  'licences-fill',
];

/** The feature on the layer that comes first in `order`; several on that layer: the first given (the top-most). */
export function firstPick<T>(features: T[], order: string[], layerOf: (f: T) => string): T | undefined {
  let best: T | undefined;
  let rank = Infinity;
  for (const f of features) {
    const r = order.indexOf(layerOf(f));
    if (r >= 0 && r < rank) { best = f; rank = r; }
  }
  return best;
}
