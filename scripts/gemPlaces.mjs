/**
 * Fields that Global Energy Monitor puts in the wrong place, moved by hand (scripts/fetch-gem.mjs). By the atlas's field id:
 *   at    [longitude, latitude]
 *   note  shown in the fact box, after the note on the production
 *   from  where the position is from
 */
const PLACES = {
  // GEM has it at 43.6487, 125.5528, near Changchun and some 170 km from the field; https://en.wikipedia.org/wiki/Jilin_oil_field
  'asia-field-jilin': { at: [124.8253, 45.1419], note: 'The marker is at the city of Songyuan, where the oil field is, not at the wells.', from: 'https://en.wikipedia.org/wiki/Songyuan' },
};

/** The field's geometry, or the place it is moved to, with the sentence that says so. */
export function placeField(id, geometry) {
  const p = PLACES[id];
  return p ? { geometry: { type: 'Point', coordinates: p.at }, moved: true, note: ` ${p.note}` } : { geometry, moved: false, note: '' };
}
