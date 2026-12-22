import { useRef, type RefObject } from 'react';
import { PANEL_W, RAIL_W, clampPanelWidth, dropEdge, maxPanelWidth } from '../lib/panelCore.mjs';

interface Props {
  width: number;
  /** the app's root: its CSS variables follow the pointer, React only hears where it was let go */
  rootRef: RefObject<HTMLElement>;
  onWidth: (w: number) => void;
  /** dragged past the widest: a full page */
  onFull: () => void;
}

/** The panel's right edge: drag it to make the panel wider or narrower; arrow keys and a double click work too. */
export default function PanelResizer({ width, rootRef, onWidth, onFull }: Props) {
  const dragging = useRef(false);
  const show = (w: number) => {
    rootRef.current?.style.setProperty('--panel-w', `${w}px`);
    rootRef.current?.style.setProperty('--map-left', `${RAIL_W + w + 12}px`);
  };
  const end = (x: number | null) => {
    if (!dragging.current) return;
    dragging.current = false;
    rootRef.current?.classList.remove('panel-dragging', 'panel-to-full');
    const drop = x == null ? { width, full: false } : dropEdge(x, window.innerWidth);
    // a full page comes back to the width the panel had before
    const w = drop.full ? width : drop.width;
    show(w);
    if (drop.full) onFull();
    else if (w !== width) onWidth(w);
  };
  return (
    <div
      className="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuenow={width}
      aria-valuemin={clampPanelWidth(1, window.innerWidth)}
      aria-valuemax={maxPanelWidth(window.innerWidth)}
      tabIndex={0}
      title="Drag to resize · all the way right for a full page · double-click to reset"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        rootRef.current?.classList.add('panel-dragging');
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const d = dropEdge(e.clientX, window.innerWidth);
        show(d.width);
        rootRef.current?.classList.toggle('panel-to-full', d.full);
      }}
      onPointerUp={(e) => end(e.clientX)}
      onPointerCancel={() => end(null)}
      onDoubleClick={() => onWidth(PANEL_W)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        e.stopPropagation();
        onWidth(clampPanelWidth(width + (e.key === 'ArrowRight' ? 40 : -40), window.innerWidth));
      }}
    />
  );
}
