import { useMemo } from 'react';
import { pct } from '../lib/format';
import { drawnScope, scopeKey, shownArcs, tradeArcs, tradeRegion, volumeText, type TradeArc, type TradeEnd, type TradeRegionId, type TradeScope } from '../lib/tradeCore.ts';
import { flowColors } from '../map/world';
import type { TradeFile, WorldFuel } from '../types';
import { flowClass, flowProps, type FlowLight } from './flowLight';
import TradeDiagram from './TradeDiagram';
import TradeShares from './TradeShares';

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

/** The flows of the world or a region in groups; a country has its shares instead. */
function groupsOf(scope: TradeScope, arcs: TradeArc[]): { title: string; arcs: TradeArc[] }[] {
  if (scope.kind !== 'region') return [{ title: '', arcs }];
  const { id } = scope;
  return [
    { title: 'Sells to other regions', arcs: arcs.filter((a) => a.to.region !== id) },
    { title: 'Buys from other regions', arcs: arcs.filter((a) => a.from.region !== id) },
    { title: 'Inside the region', arcs: arcs.filter((a) => a.from.region === id && a.to.region === id) },
  ];
}

const TITLES: Record<TradeScope['kind'], string> = { world: 'Flows between regions', region: 'Flows', country: 'Trade' };

/** A region's ends smaller than this share of its trade are put together in the diagram. */
const JOIN = 0.015;

/**
 * The flows of a step: for the world and a region as a diagram and a list, for a country as shares of what it buys and
 * sells. "Main flows / All" is for the list and the map. A country without flows of its own shows its region's.
 */
export function FlowSection({ trade, fuel, scope: wanted, all, onAll, onMap, dark, light, ...pick }: {
  trade: TradeFile;
  fuel: WorldFuel;
  scope: TradeScope;
  all: boolean;
  onAll: (all: boolean) => void;
  /** the trade flows are switched on */
  onMap: boolean;
  dark: boolean;
  /** the flow lit up here and on the map */
  light: FlowLight;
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
  const name = (end: TradeEnd) => <EndName end={end} scope={scope} {...pick} />;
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
        {shown.length === arcs.length ? `${arcs.length} ${arcs.length === 1 ? 'flow' : 'flows'}${onMap ? ' – as on the map.' : '. Trade flows are off on the map.'}`
          : scope.kind === 'country' && !onMap ? `${arcs.length} flows. Trade flows are off on the map.`
          : `${onMap ? 'On the map: t' : 'T'}he ${shown.length} largest of ${arcs.length}, ${pct(share)} of the volume.${onMap ? '' : ' Trade flows are off on the map.'}`}
      </p>
      {scope.kind === 'country' ? (
        <TradeShares trade={trade} code={scope.code} fuel={fuel} flows={arcs.length} all={all} colors={colors} light={light} name={name} />
      ) : (
        <div className="trade-view">
          <TradeDiagram arcs={arcs} join={scope.kind === 'world' ? 0 : JOIN} height={scope.kind === 'world' ? 400 : 460} colors={colors} light={light} name={name} />
          <div className="trade-list">
            {groupsOf(scope, shown).filter((g) => g.arcs.length).map((g) => (
              <div key={g.title}>
                {g.title && <h4 className="trade-group">{g.title}</h4>}
                <ol className="country-rank">
                  {g.arcs.map((a) => (
                    <li key={a.id} {...flowProps(light, a.id)} className={`trade-row${flowClass(light, a.id)}`}>
                      <span className="trade-ends">{name(a.from)} → {name(a.to)}</span>
                      <button type="button" className="flow-keep" aria-pressed={light.pinned === a.id}>{volumeText(a)} <span className="muted">{a.group}</span></button>
                      <i className="country-bar"><i style={{ width: `${(a.mtoe / max) * 100}%`, background: colors[a.group] }} /></i>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
