/**
 * The Tour: the whole world first, then the largest producing basins from west to east. Plain JS; types in
 * tourCore.d.mts.
 */

/** how long the tour stays at each stop (ms) */
export const TOUR_STEP_MS = 9000;

/** "8870EEEEE/Athabasca Oil Asset" → "Athabasca Oil Asset" (AER reports assets under a code); each name once. */
const cleanTop = (names) => [...new Set(names.map((n) => n.replace(/^[0-9A-Z]{6,}\//, '')))];

/** The `n` largest producing basins, largest first. */
export function largestBasins(basins, n) {
  return basins.filter((b) => b.kboed > 0).sort((a, b) => b.kboed - a.kboed).slice(0, n);
}

/** The stops of the tour; none when there are fewer than two producing basins to visit. */
export function tourStops(basins, { count = 12, world }) {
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
export function stepTour(i, n, dir) {
  return (((i + dir) % n) + n) % n;
}
