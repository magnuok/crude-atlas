import type { MouseEvent, PointerEvent } from 'react';

/** One flow lit up in the map, the diagram and the list at once: while pointed at, or kept by a click. Ids as in tradeArcs. */
export interface FlowLight {
  hover: string | null;
  pinned: string | null;
  onHover: (id: string | null) => void;
  /** the same one again: let go */
  onPin: (id: string | null) => void;
}

/** What makes an element stand for a flow. A finger does not hover: it would leave the flow lit. A name or button inside keeps its own click. */
export const flowProps = (light: FlowLight, id: string) => ({
  onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') light.onHover(id); },
  onPointerLeave: (e: PointerEvent) => { if (e.pointerType === 'mouse') light.onHover(null); },
  onClick: (e: MouseEvent) => { if (!(e.target as Element).closest('button:not(.flow-keep)')) light.onPin(id); },
});

export const flowClass = (light: FlowLight, id: string) => (id === light.pinned || id === light.hover ? ' lit' : light.pinned ? ' dim' : '');
