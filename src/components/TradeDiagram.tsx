import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fmt } from '../lib/format';
import { arcText, type TradeArc, type TradeEnd, type TradeGroup } from '../lib/tradeCore.ts';
import { bandPath, diagramLayout, type DiagramEnd } from '../lib/tradeDiagramCore.ts';
import { flowProps, type FlowLight } from './flowLight';
import ByInput from './ByInput';

/** a bar at each edge, and the gap before its bands */
const BAR = 6, BAR_GAP = 2;
/** a thin band can still be pointed at */
const HIT = 8;

/**
 * Who sells to whom, how much: sellers left, buyers right, a band per flow. All flows of the step, so the heights
 * are the totals; the main ones stand out. The list beside it says the same in text, so the drawing is hidden from screen readers.
 */
export default function TradeDiagram({ arcs, join, height, colors, light, name }: {
  /** the largest first */
  arcs: TradeArc[];
  /** share under which ends are put together */
  join: number;
  height: number;
  colors: Record<TradeGroup, string>;
  light: FlowLight;
  /** the name of an end, as the link that opens it */
  name: (end: TradeEnd) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // on the full page there is room for more
  const layout = useMemo(() => diagramLayout(arcs, { height: width > 560 ? Math.max(height, 560) : height, join }), [arcs, width, height, join]);
  const kept = arcs.find((a) => a.id === (light.hover ?? light.pinned));
  const names = (ends: DiagramEnd[], side: 'sellers' | 'buyers') => ends.map((e) => (
    <span key={e.key} className={`diagram-name ${side}`} style={{ top: e.labelY }}>
      {e.end ? name(e.end) : e.name} <span className="diagram-value">{fmt(e.mtoe, e.mtoe < 10 ? 1 : 0)}</span>
    </span>
  ));
  return (
    <div className="trade-diagram">
      <div className="diagram-head"><span>Sells</span><span>Mtoe a year</span><span>Buys</span></div>
      <div className="diagram-box" ref={box} style={{ height: layout.height }}>
        {width > 0 && (
          <svg width={width} height={layout.height} aria-hidden="true">
            {/* the small ones last: on top, where they can be reached */}
            {layout.bands.map((b) => {
              const { id, group } = b.arc;
              const lit = id === light.pinned || id === light.hover;
              const d = bandPath(b, width, BAR + BAR_GAP);
              return (
                <g key={id} {...flowProps(light, id)} className={`band${b.main ? ' main' : ''}${lit ? ' lit' : light.pinned ? ' dim' : ''}`}>
                  <path d={d} fill={colors[group]} />
                  {b.h < HIT && <path d={d} className="band-hit" strokeWidth={HIT - b.h} />}
                </g>
              );
            })}
            {layout.sellers.map((e) => <rect key={e.key} x={0} y={e.y} width={BAR} height={Math.max(e.h, 1)} rx={2} />)}
            {layout.buyers.map((e) => <rect key={e.key} x={width - BAR} y={e.y} width={BAR} height={Math.max(e.h, 1)} rx={2} />)}
          </svg>
        )}
        {names(layout.sellers, 'sellers')}
        {names(layout.buyers, 'buyers')}
      </div>
      <p className="small diagram-line">
        {kept ? <><b>{kept.from.name} → {kept.to.name}</b> {arcText(kept)}</>
          : <span className="muted"><ByInput mouse="Click" touch="Tap" /> a band to keep it lit, a name to open it.</span>}
      </p>
    </div>
  );
}
