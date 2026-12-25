import { useMemo } from 'react';
import { fmt, pct } from '../lib/format';
import { TRADE_REGIONS, drawnScope, regionTotals, scopeKey, shownArcs, tradeArcs, tradeRegion, volumeText, type TradeArc, type TradeEnd, type TradeRegionId, type TradeScope } from '../lib/tradeCore.ts';
import { flowColors } from '../map/world';
import type { TradeFile, WorldFuel } from '../types';

export interface TradePick {
  /** ISO3 */
  onCountry: (code: string) => void;
  onRegion: (id: TradeRegionId) => void;
}

const isWhole = (e: TradeEnd) => e.id.startsWith('r:');
/** The page an end opens: a country its own, a region (or one of the source's sums) the region – unless that is the page already open. */
function EndName({ end, scope, onCountry, onRegion }: { end: TradeEnd; scope: TradeScope } & TradePick) {
  const here = end.code ? scope.kind === 'country' && scope.code === end.code : scope.kind === 'region' && scope.id === end.region;
  if (here) return <span>{end.name}</span>;
  return (
    <button type="button" className="trade-end" title={isWhole(end) || end.code ? undefined : `A sum in the source, not one country. Opens ${tradeRegion(end.region).name}.`} onClick={() => (end.code ? onCountry(end.code) : onRegion(end.region))}>
      {end.name}
    </button>
  );
}

interface Group { title: string; arcs: TradeArc[]; /** only the other end is named */ partner?: 'from' | 'to' }
function groupsOf(scope: TradeScope, arcs: TradeArc[]): Group[] {
  if (scope.kind === 'world') return [{ title: '', arcs }];
  if (scope.kind === 'country') return [
    { title: 'Sells to', arcs: arcs.filter((a) => a.from.id === scope.code), partner: 'to' },
    { title: 'Buys from', arcs: arcs.filter((a) => a.to.id === scope.code), partner: 'from' },
  ];
  const { id } = scope;
  return [
    { title: 'Sells to other regions', arcs: arcs.filter((a) => a.to.region !== id) },
    { title: 'Buys from other regions', arcs: arcs.filter((a) => a.from.region !== id) },
    { title: 'Inside the region', arcs: arcs.filter((a) => a.from.region === id && a.to.region === id) },
  ];
}

const TITLES: Record<TradeScope['kind'], string> = { world: 'Flows between regions', region: 'Flows', country: 'Trade' };

/** The flows of a step – the ones on the map – with "Main flows / All". A country without flows of its own shows its region's. */
export function FlowSection({ trade, fuel, scope: wanted, all, onAll, onMap, dark, ...pick }: {
  trade: TradeFile;
  fuel: WorldFuel;
  scope: TradeScope;
  all: boolean;
  onAll: (all: boolean) => void;
  /** the trade flows are switched on */
  onMap: boolean;
  dark: boolean;
} & TradePick) {
  const scope = drawnScope(trade, fuel, wanted);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const arcs = useMemo(() => tradeArcs(trade, fuel, scope), [trade, fuel, scopeKey(scope)]);
  if (!arcs.length) return null;
  const shown = shownArcs(arcs, all);
  const share = shown.reduce((s, a) => s + a.mtoe, 0) / arcs.reduce((s, a) => s + a.mtoe, 0);
  const max = arcs[0].mtoe;
  const colors = flowColors(dark);
  const title = scopeKey(scope) !== scopeKey(wanted) && scope.kind === 'region' ? `Flows of ${tradeRegion(scope.id).name}` : TITLES[scope.kind];
  return (
    <section className="trade-flows">
      <div className="trade-head">
        <div className="kicker">{title}</div>
        {arcs.length > shownArcs(arcs, false).length && (
          <div className="seg" role="group" aria-label="How many flows">
            <button className={all ? '' : 'on'} aria-pressed={!all} onClick={() => onAll(false)}>Main flows</button>
            <button className={all ? 'on' : ''} aria-pressed={all} onClick={() => onAll(true)}>All {arcs.length}</button>
          </div>
        )}
      </div>
      <p className="small muted trade-basis">
        {shown.length < arcs.length ? `The ${shown.length} largest of ${arcs.length}, ${pct(share)} of the volume` : `${arcs.length} ${arcs.length === 1 ? 'flow' : 'flows'}`}
        {onMap ? ' – as on the map.' : '. Trade flows are off on the map.'}
      </p>
      {groupsOf(scope, shown).filter((g) => g.arcs.length).map((g) => (
        <div key={g.title}>
          {g.title && <h4 className="trade-group">{g.title}</h4>}
          <ol className="country-rank">
            {g.arcs.map((a) => (
              <li key={a.id} className="trade-row">
                <span className="trade-ends">
                  {g.partner ? <EndName end={a[g.partner]} scope={scope} {...pick} /> : <><EndName end={a.from} scope={scope} {...pick} /> → <EndName end={a.to} scope={scope} {...pick} /></>}
                </span>
                <span className="trade-volume">{volumeText(a)} <span className="muted">{a.group}</span></span>
                <i className="country-bar"><i style={{ width: `${(a.mtoe / max) * 100}%`, background: colors[a.group] }} /></i>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

/** The regions with what they trade with the others: the way in by keyboard and on a phone. */
export function RegionList({ trade, fuel, onRegion }: { trade: TradeFile; fuel: WorldFuel; onRegion: (id: TradeRegionId) => void }) {
  const totals = regionTotals(trade, fuel);
  const rows = TRADE_REGIONS.map((r) => ({ ...r, ...totals.get(r.id)! })).sort((a, b) => b.out + b.in - a.out - a.in);
  const max = Math.max(...rows.flatMap((r) => [r.out, r.in]), 1);
  return (
    <>
      <div className="kicker flow-title">Regions</div>
      <div className="country-heading regions"><span>Region</span><span>Sells to others</span><span>Buys from others</span></div>
      <ol className="country-rank">
        {rows.map((r) => (
          <li key={r.id}>
            <button className="country-row regions" onClick={() => onRegion(r.id)}>
              <span className="country-name" title={r.name}>{r.name}</span>
              <span className="country-value"><i className="country-bar"><i style={{ width: `${(r.out / max) * 100}%` }} /></i><b>{fmt(r.out, 0)}</b></span>
              <span className="country-value"><i className="country-bar consumption"><i style={{ width: `${(r.in / max) * 100}%` }} /></i><b>{fmt(r.in, 0)}</b></span>
            </button>
          </li>
        ))}
      </ol>
      <p className="small muted right">Mtoe a year</p>
    </>
  );
}
