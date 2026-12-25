/**
 * Fields that Global Energy Monitor puts in the wrong place, moved by hand (scripts/fetch-gem.mjs). By the atlas's field id:
 *   at    [longitude, latitude]
 *   note  shown in the fact box, after the note on the production
 *   from  where the position is from
 */
const PLACES = {
  // GEM has it at 43.6487, 125.5528, near Changchun and some 170 km from the field; https://en.wikipedia.org/wiki/Jilin_oil_field
  'asia-field-jilin': { at: [124.8253, 45.1419], note: 'The marker is at the city of Songyuan, where the oil field is, not at the wells.', from: 'https://en.wikipedia.org/wiki/Songyuan' },
  // GEM has it at -15.2539, 123.5382; the plant's flare is by the Prelude field, some 475 km from Broome as Shell says
  'au-field-prelude-flng': { at: [123.3183, -13.7858], note: 'The marker is at the floating plant, where satellites see its flare; Global Energy Monitor places it 165 km further south.', from: 'https://zenodo.org/records/24505991' },
  // GEM has it at 24.422, 53.313; its two platforms in OGIM fit "45 km northeast of Das Island"
  'me-field-abu-al-bukhoosh': { at: [53.156, 25.496], note: 'The marker is at the field’s platforms, north-east of Das Island; Global Energy Monitor places it 120 km further south.', from: 'https://zenodo.org/records/24505991' },
};

/** The field's geometry, or the place it is moved to, with the sentence that says so. */
export function placeField(id, geometry) {
  const p = PLACES[id];
  return p ? { geometry: { type: 'Point', coordinates: p.at }, moved: true, note: ` ${p.note}` } : { geometry, moved: false, note: '' };
}
