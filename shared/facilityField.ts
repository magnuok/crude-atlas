/**
 * Plants on land that process everything one field produces, and nothing else, kept by hand: plant → field.
 * Plants fed by parts of several fields (Kårstø, Kollsnes, Nyhamna …) are left out: no source says how much each took in.
 */
const PLANT_FIELDS: Record<string, string> = {
  // Melkøya (Hammerfest LNG) ← Snøhvit: "the well stream … is transported in a 160-kilometre pipeline to … Melkøya" (Sodir, Snøhvit, Transport)
  'no-facility-363441': 'no-field-2053062',
};

/** The field whose production a facility's fact box shows; `plant`: it is the field the plant processes, not one it belongs to. */
export function productionField(p: { id: string; belongsToKind?: unknown; belongsToNpdid?: unknown }, region: string): { id: string; plant: boolean } | null {
  if (p.belongsToKind === 'FIELD' && p.belongsToNpdid) return { id: `${region}-field-${p.belongsToNpdid}`, plant: false };
  const field = PLANT_FIELDS[p.id];
  return field ? { id: field, plant: true } : null;
}
