/**
 * The Tour: the whole world first, then the largest producing basins from west to east.
 */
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

/** how long the tour stays at each stop (ms) */
export const TOUR_STEP_MS: 9000 = 9000;

/** "8870EEEEE/Athabasca Oil Asset" → "Athabasca Oil Asset" (AER reports assets under a code); each name once. */
const cleanTop = (names: string[]) => [...new Set(names.map((n) => n.replace(/^[0-9A-Z]{6,}\//, '')))];

/** The `n` largest producing basins, largest first. */
export function largestBasins(basins: Basin[], n: number): Basin[] {
  return basins.filter((b) => b.kboed > 0).sort((a, b) => b.kboed - a.kboed).slice(0, n);
}

/** The stops of the tour; none when there are fewer than two producing basins to visit. */
export function tourStops(basins: Basin[], { count = 12, world }: { count?: number; world: [number, number, number, number] }): TourStop[] {
  const picked = largestBasins(basins, count).sort((a, b) => a.lon - b.lon);
  if (picked.length < 2) return [];
  const intro = {
    id: 'world',
    name: "The world's oil & gas",
    kboed: basins.reduce((s, b) => s + (b.kboed || 0), 0),
    fields: basins.reduce((s, b) => s + (b.fields || 0), 0),
    countries: [],
    top: [],
    bbox: world,
    world: true,
  };
  return [intro, ...picked.map((b) => ({ id: b.id, name: b.name, kboed: b.kboed, fields: b.fields, countries: b.countries, top: cleanTop(b.top), bbox: b.bbox }))];
}

/** The next (dir 1) or previous (dir -1) stop, wrapping around. */
export function stepTour(i: number, n: number, dir: 1 | -1): number {
  return (((i + dir) % n) + n) % n;
}
