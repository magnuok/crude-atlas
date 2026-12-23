/**
 * CO₂ storage: the colour, stages and texts of the layer. Shared by the app, scripts/build-tiles.mjs and the node
 * tests (scripts/storageApp.test.mjs). The data comes from scripts/fetch-storage.mjs.
 */

/** Storage areas and CO₂ pipelines, everywhere (told apart from the other map colours, also when colour-blind) */
export const STORAGE_COLOR = '#0d9488';

export type StorageStage = 'Storing' | 'Permitted' | 'Exploring';
export const STAGES: StorageStage[] = ['Storing', 'Permitted', 'Exploring'];

/** Where an area's marker sits (`at`), as a geometry for the tiles. */
export function storagePoint(p: { at?: unknown }): { type: 'Point'; coordinates: [number, number] } | null {
  const at = p.at;
  return Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) ? { type: 'Point', coordinates: [at[0], at[1]] } : null;
}

/** Words an area is found by besides its name: its licence number, its operator, the licence it is part of. */
export function storageAlso(p: { name?: unknown; licence?: unknown; operator?: unknown; part?: unknown }): string {
  return [p.licence !== p.name ? p.licence : '', p.operator, p.part].filter(Boolean).join(' ');
}
