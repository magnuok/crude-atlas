/**
 * The trade flow diagram (docs/superpowers/specs/2026-12-25-trade-flow-diagram-design.md): sellers left, buyers right,
 * a band per flow, everything stacked in one scale. Only the geometry, so it can be tested (scripts/trade-diagram.test.mjs).
 */
import { shownArcs, type TradeArc, type TradeEnd } from './tradeCore.ts';

export interface DiagramEnd {
  key: string;
  name: string;
  /** null: several small ends together, "5 others" */
  end: TradeEnd | null;
  mtoe: number;
  /** its bar: top and height */
  y: number;
  h: number;
  /** the middle of its name */
  labelY: number;
}
export interface DiagramBand {
  arc: TradeArc;
  /** one of the main flows, which the map and the list show */
  main: boolean;
  h: number;
  /** its top at the seller and at the buyer */
  y0: number;
  y1: number;
}
export interface Diagram { sellers: DiagramEnd[]; buyers: DiagramEnd[]; bands: DiagramBand[]; height: number }

const GAP = 5;
/** room for a name, however small the end */
const SLOT = 16;
const OTHERS = 'others';

interface Side { ends: DiagramEnd[]; /** where an end's bands go */ at: (id: string) => number }

function sideOf(arcs: TradeArc[], pick: 'from' | 'to', join: number, total: number): Side {
  const sums = new Map<string, DiagramEnd>();
  for (const a of arcs) {
    const e = a[pick];
    const s = sums.get(e.id) ?? { key: e.id, name: e.name, end: e, mtoe: 0, y: 0, h: 0, labelY: 0 };
    s.mtoe += a.mtoe;
    sums.set(e.id, s);
  }
  const all = [...sums.values()].sort((a, b) => b.mtoe - a.mtoe);
  const small = all.filter((e) => e.mtoe / total < join);
  if (small.length < 2) return { ends: all, at: (id) => all.findIndex((e) => e.key === id) };
  const joined = new Set(small.map((e) => e.key));
  const ends = all.filter((e) => !joined.has(e.key));
  ends.push({ key: OTHERS, name: `${small.length} others`, end: null, mtoe: small.reduce((s, e) => s + e.mtoe, 0), y: 0, h: 0, labelY: 0 });
  return { ends, at: (id) => (joined.has(id) ? ends.length - 1 : ends.findIndex((e) => e.key === id)) };
}

/** px per Mtoe at which the ends fit in `height`, each with room for its name. */
function scaleFor(ends: DiagramEnd[], height: number): number {
  const room = height - (ends.length - 1) * GAP;
  let slots = 0;
  let k = 0;
  // ends too small for a name take a fixed slot; the others share what is left (largest first, so they drop off at the end)
  for (; slots < ends.length; slots++) {
    const big = ends.filter((e, _, l) => l.filter((o) => o.mtoe < e.mtoe).length >= slots);
    k = (room - (ends.length - big.length) * SLOT) / big.reduce((s, e) => s + e.mtoe, 0);
    if (big.every((e) => e.mtoe * k >= SLOT)) return k;
  }
  return k;
}

/** Ends whose share is under `join` are put together when there are two or more. The box grows if its names need it. */
export function diagramLayout(arcs: TradeArc[], { height: wanted, join }: { height: number; join: number }): Diagram {
  const total = arcs.reduce((s, a) => s + a.mtoe, 0);
  if (!(total > 0)) return { sellers: [], buyers: [], bands: [], height: 0 };
  const from = sideOf(arcs, 'from', join, total), to = sideOf(arcs, 'to', join, total);
  // names alone must leave some of the height to the volumes
  const height = Math.max(wanted, Math.max(from.ends.length, to.ends.length) * (SLOT + GAP) + 60);
  const k = Math.min(scaleFor(from.ends, height), scaleFor(to.ends, height));
  for (const { ends } of [from, to]) {
    let y = 0;
    for (const e of ends) {
      e.h = e.mtoe * k;
      const slot = Math.max(e.h, SLOT);
      e.y = y + (slot - e.h) / 2;
      e.labelY = y + slot / 2;
      y += slot + GAP;
    }
  }
  const main = new Set(shownArcs(arcs, false).map((a) => a.id));
  const bands = arcs.map((arc): DiagramBand => ({ arc, main: main.has(arc.id), h: arc.mtoe * k, y0: 0, y1: 0 }));
  // at each end the bands lie in the order of the ends they go to, so they cross as little as they can; oil above gas
  const stack = (side: Side, other: Side, near: 'from' | 'to', far: 'from' | 'to', y: 'y0' | 'y1') => {
    const used = side.ends.map((e) => e.y);
    const order = [...bands].sort((p, q) => other.at(p.arc[far].id) - other.at(q.arc[far].id) || p.arc[far].id.localeCompare(q.arc[far].id) || (p.arc.group === q.arc.group ? 0 : p.arc.group === 'oil' ? -1 : 1));
    for (const b of order) {
      const i = side.at(b.arc[near].id);
      b[y] = used[i];
      used[i] += b.h;
    }
  };
  stack(from, to, 'from', 'to', 'y0');
  stack(to, from, 'to', 'from', 'y1');
  return { sellers: from.ends, buyers: to.ends, bands, height };
}

const px = (v: number) => String(Math.round(v * 100) / 100);
/** The outline of a band between the bars (`bar` px wide with their gap) at both edges of a drawing `width` px wide. */
export function bandPath({ h, y0, y1 }: Pick<DiagramBand, 'h' | 'y0' | 'y1'>, width: number, bar: number): string {
  const x0 = px(bar), x1 = px(width - bar), m = px(width / 2);
  const [a0, a1, b0, b1] = [y0, y1, y0 + h, y1 + h].map(px);
  return `M${x0} ${a0} C${m} ${a0} ${m} ${a1} ${x1} ${a1} V${b1} C${m} ${b1} ${m} ${b0} ${x0} ${b0} Z`;
}
