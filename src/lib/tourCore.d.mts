import type { Basin } from '../map/basins';

export interface TourStop {
  id: string;
  name: string;
  kboed: number;
  fields: number;
  countries: string[];
  top: string[];
  bbox: [number, number, number, number];
  world?: boolean;
}
export const TOUR_STEP_MS: 9000;
export function tourStops(basins: Basin[], opts: { count?: number; world: [number, number, number, number] }): TourStop[];
export function stepTour(i: number, n: number, dir: 1 | -1): number;
export function largestBasins(basins: Basin[], n: number): Basin[];
