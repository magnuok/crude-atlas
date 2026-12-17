/** The status line beside the legend: what is in view, and how fresh the live data is. */

/** "5 min ago", "2 h ago", "3 days ago" */
export function ago(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(ms / 3600000);
  if (h < 48 && ms < 86400000) return `${h} h ago`;
  const d = Math.round(ms / 86400000);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const kboe = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} Mboe/d` : `${v < 10 ? v.toFixed(1) : Math.round(v)} kboe/d`);

export function statusParts({ producing, kboed, tankers, aisAt, now }) {
  const parts = producing > 0 ? [`${producing.toLocaleString('en')} producing field${producing === 1 ? '' : 's'}`, `${kboe(kboed)} in view`] : ['No producing fields in view'];
  if (tankers != null) parts.push(`${tankers.toLocaleString('en')} tanker${tankers === 1 ? '' : 's'}`);
  const t = aisAt ? Date.parse(aisAt) : NaN;
  if (Number.isFinite(t)) parts.push(`AIS ${ago(Math.max(0, now - t))}`);
  return parts;
}
