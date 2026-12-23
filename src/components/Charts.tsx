import { useEffect, useState, type ReactNode } from 'react';
import { keepTrying } from '../lib/loadCore.mjs';

type Recharts = typeof import('../lib/recharts');

let loaded: Recharts | null = null;
const load = () => import('../lib/recharts').then((m) => (loaded = m));

/** Fetches the chart code ahead of the first chart, once the page has nothing better to do. */
export function preloadCharts() {
  const go = () => { load().catch(() => { /* the first chart asks again */ }); };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 10000 });
  else setTimeout(go, 3000);
}

/**
 * Draws charts with Recharts, which is loaded when the first one is shown: `<Charts height={200}>{(R) => <R.AreaChart …>}</Charts>`.
 * Until then an empty box of the same height, so nothing jumps.
 */
export default function Charts({ height, children }: { height: number | string; children: (recharts: Recharts) => ReactNode }) {
  const [recharts, setRecharts] = useState(loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => (recharts ? undefined : keepTrying(load, { done: setRecharts, failed: () => setFailed(true) })), [recharts]);
  if (recharts) return <>{children(recharts)}</>;
  return (
    <div className="chart-wait muted small" style={{ height }}>
      {/* also after a new version of the site was published while this page was open: its files have new names */}
      {failed && <>The chart could not be loaded. <button className="link-btn" onClick={() => window.location.reload()}>Load the page again</button></>}
    </div>
  );
}
