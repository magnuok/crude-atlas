/**
 * The field whose production a facility's fact box shows; `plant`: it is the field the plant processes, not one it
 * belongs to. Plants fed by parts of several fields (Kårstø, Kollsnes, Nyhamna …) show none: no source says how much
 * each took in. `fedBy` and `fedWhole` come from scripts/plantFields.mjs.
 */
export function productionField(
  p: { id: string; belongsToKind?: unknown; belongsToNpdid?: unknown; fedBy?: unknown; fedWhole?: unknown },
  region: string,
): { id: string; plant: boolean } | null {
  if (p.belongsToKind === 'FIELD' && p.belongsToNpdid) return { id: `${region}-field-${p.belongsToNpdid}`, plant: false };
  return p.fedWhole && Array.isArray(p.fedBy) && p.fedBy.length === 1 ? { id: String(p.fedBy[0]), plant: true } : null;
}
