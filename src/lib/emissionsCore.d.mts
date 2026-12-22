export const WORLD_UNTIL: number;
export const ALL_SOURCES_FROM: number;
export interface EmissionFigure { value: number; scope: 'world' | 'larger' | 'all' }
export function emissionFigure(x: { zoom: number; focused: boolean; shown: number; total?: number }): EmissionFigure;
export function latestTotals(): { add(layer: string, p: { id?: unknown; latest?: unknown }): void; sums(): { flares: number; emissions: number } };
