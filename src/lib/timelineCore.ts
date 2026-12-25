/** Where the History timeline starts and ends, and how Play goes through it. */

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

/** The timeline's last year: the production figures' (`dataTo`), or the latest event's when the story goes on after them. */
export const timelineEnd = (dataTo: number, events: readonly { year: number }[]): number =>
  events.reduce((to, e) => Math.max(to, e.year), dataTo);

/** The year whose production figures are shown at `year`: after the last figures, those of their last year. */
export const figuresYear = (year: number, dataTo: number): number => Math.min(year, dataTo);

/**
 * Play's next stop: the next event of the same year, else the following year with its first event (if any).
 * null: the story is over. `events` in order of year.
 */
export function nextStep<E extends { id: string; year: number }>(
  at: { year: number; eventId: string | null },
  to: number,
  events: readonly E[],
): { year: number; event: E | null } | null {
  const i = at.eventId ? events.findIndex((e) => e.id === at.eventId) : -1;
  const following = i >= 0 ? events[i + 1] : undefined;
  if (following?.year === at.year) return { year: at.year, event: following };
  if (at.year >= to) return null;
  const year = at.year + 1;
  return { year, event: events.find((e) => e.year === year) ?? null };
}
