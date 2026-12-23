import { gasText, oilText } from '../../shared/placeCore.ts';

/** The status line beside the legend: what is in view, and how fresh the live data is. */

/** "5 min ago", "2 h ago", "3 days ago" */
export function ago(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(ms / 3600000);
  if (h < 48 && ms < 86400000) return `${h} h ago`;
  const d = Math.round(ms / 86400000);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const kboe = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} Mboe/d` : `${v < 10 ? v.toFixed(1) : Math.round(v)} kboe/d`);

/**
 * `official`: the whole world is in view – its official production, as in the panel, instead of the fields' sum.
 * `producing` null: the fields in view are not counted yet.
 * `compact` (phones): "1,525 fields · 167 Mboe/d · 171 tankers" – what is in view goes without saying, no AIS age.
 */
export function statusParts({ producing, kboed, tankers, aisAt, now, compact = false, official = null }: { producing: number | null; kboed: number; tankers?: number | null; aisAt?: string | null; now: number; compact?: boolean; official?: { oilKbd: number | null; gasBcm: number | null } | null }): string[] {
  const world = [...(official?.oilKbd != null ? [`${oilText(official.oilKbd)} oil`] : []), ...(official?.gasBcm != null ? [`${gasText(official.gasBcm)} gas`] : [])];
  const parts = world.length ? [...(compact ? [] : ['Whole world']), ...world]
    : producing == null ? ['Counting the fields in view…']
    : producing > 0
    ? [`${producing.toLocaleString('en')} ${compact ? '' : 'producing '}field${producing === 1 ? '' : 's'}`, compact ? kboe(kboed) : `${kboe(kboed)} in view`]
    : [compact ? 'No producing fields here' : 'No producing fields in view'];
  if (tankers != null) parts.push(`${tankers.toLocaleString('en')} tanker${tankers === 1 ? '' : 's'}`);
  if (compact) return parts;
  const t = aisAt ? Date.parse(aisAt) : NaN;
  if (Number.isFinite(t)) parts.push(`AIS ${ago(Math.max(0, now - t))}`);
  return parts;
}
