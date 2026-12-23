/** Where the History timeline starts. */

/** Opened without a year, History shows the 1973 oil embargo: the first event years (from 1846) have no figures at all. */
export const OPENING_YEAR = 1973;

/**
 * What ▶ / ❚❚ changes. The story is told from the first wells, so Play starts there when the user has not chosen a
 * year (`opening`) or the timeline is at its end; otherwise it goes on from the year shown.
 */
export function playPatch(
  { year, playing, opening }: { year: number; playing: boolean; opening: boolean },
  from: number,
  to: number,
): { playing: boolean; opening?: false; year?: number; eventId?: null } {
  if (playing) return { playing: false };
  return { playing: true, ...(opening || year >= to ? { year: from, eventId: null } : {}), opening: false };
}
