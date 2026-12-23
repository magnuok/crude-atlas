/**
 * Yearly production and the year that is not over yet: nine months of volumes beside twelve look like a collapse.
 *
 */

export interface UnfinishedYear { y: string; months: number }


/**
 * The last year that every source has reported in full. `cutoffs`: "2026-09" for monthly sources, "2025" for annual
 * ones – those only lag, so they cut nothing beyond the calendar year that is still running.
 */
export function completeThrough(cutoffs: string[], now: Date = new Date()): number {
  let through = now.getUTCFullYear() - 1;
  for (const c of cutoffs) {
    const [y, m] = String(c).split('-').map(Number);
    if (y && m) through = Math.min(through, m === 12 ? y : y - 1);
  }
  return through;
}

/**
 * The last year of a monthly series when it is still being reported: `last` = its last month ("2026-09"), `months` =
 * how many months of that year it has. null when the year is finished – also for a field that shut down in mid-year.
 */
export function unfinishedYear(last: string | undefined, months: number, now: Date = new Date()): UnfinishedYear | null {
  const [y, m] = String(last ?? '').split('-').map(Number);
  if (!y || !m || m === 12) return null;
  const age = now.getUTCFullYear() * 12 + now.getUTCMonth() - (y * 12 + m - 1);
  return age <= 12 ? { y: String(y), months } : null;
}

/** Yearly rows for the chart. Volumes leave the unfinished year out; rates (kboe/d) keep it, it is a fair average. */
export function chartYears<T extends { t: string }>(rows: T[], unfinished: UnfinishedYear | null, volumes: boolean): T[] {
  if (!unfinished || !volumes) return rows;
  const done = rows.filter((r) => r.t !== unfinished.y);
  return done.length ? done : rows;
}
