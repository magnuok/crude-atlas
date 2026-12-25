import { useCallback, useEffect, useRef, useState } from 'react';
import { ORDER, afterDrag, createSpeed, isDrag, tapped, type Snap } from './sheetCore.ts';

export type { Snap };

/** What drags the sheet by a touch wherever the text under it is scrolled to: the heads that stay in view. */
const HEADS = '.detail-head, .place-bar';
/** ms in which a click belongs to the tap that was already answered */
const SAME_TAP = 400;

/** Reads the iOS safe-area insets (notch / home indicator) once per resize. */
function safeAreas(): { top: number; bottom: number } {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const out = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  probe.remove();
  return out;
}

function heights(): Record<Snap, number> {
  const vh = window.innerHeight;
  const safe = safeAreas();
  const peek = Math.round(78 + safe.bottom);
  const full = Math.round(vh - Math.max(safe.top, 12) - 8);
  const half = Math.round(Math.min(Math.max(vh * 0.48, peek + 160), full - 120));
  return { peek, half, full };
}

/**
 * State + gestures for the mobile bottom sheet. The current height is exposed as the CSS variable
 * `--sheet-h` on the app root, which the sheet, the timeline, chips and map controls all read.
 * While dragging we write the variable directly (no React render per frame).
 */
export function useSheet(enabled: boolean, initial: Snap = 'half') {
  const [snap, setSnapState] = useState<Snap>(initial);
  const [sizes, setSizes] = useState(() => (typeof window === 'undefined' ? { peek: 80, half: 400, full: 760 } : heights()));
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const sizesRef = useRef(sizes);
  sizesRef.current = sizes;

  useEffect(() => {
    const on = () => setSizes(heights());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);

  const apply = (h: number) => rootRef.current?.style.setProperty('--sheet-h', `${h}px`);

  const go = useCallback((s: Snap) => {
    snapRef.current = s;
    setSnapState(s);
    apply(sizesRef.current[s]);
  }, []);

  /** the height before something was opened: back to it when that is closed again (null: the user chose the height since) */
  const before = useRef<Snap | null>(null);

  const setSnap = useCallback((s: Snap) => {
    before.current = null;
    go(s);
  }, [go]);

  /** Make sure at least `min` of the sheet is showing (e.g. half when a tab was opened). */
  const ensure = useCallback((min: Snap) => {
    before.current = null;
    if (ORDER.indexOf(snapRef.current) < ORDER.indexOf(min)) go(min);
  }, [go]);
  /** Lower the sheet to at most `max` (e.g. half when flying to something so it stays visible). */
  const limit = useCallback((max: Snap) => {
    if (ORDER.indexOf(snapRef.current) > ORDER.indexOf(max)) setSnap(max);
  }, [setSnap]);
  /** Half the screen for something that was opened, with the map in view. `restore` goes back to the height before the first of them. */
  const show = useCallback((first: boolean) => {
    if (first) before.current = snapRef.current;
    go('half');
  }, [go]);
  const restore = useCallback(() => {
    if (before.current) setSnap(before.current);
  }, [setSnap]);
  /** The handle: open or closed. */
  const toggle = useCallback(() => setSnap(tapped(snapRef.current)), [setSnap]);

  // ---- drag ---------------------------------------------------------------------------------
  const drag = useRef<{ y0: number; h0: number; h: number; speed: ReturnType<typeof createSpeed> } | null>(null);

  const start = useCallback((y: number) => {
    const h0 = sizesRef.current[snapRef.current];
    const speed = createSpeed();
    speed.add(y, performance.now());
    drag.current = { y0: y, h0, h: h0, speed };
    rootRef.current?.classList.add('sheet-dragging');
  }, []);

  const move = useCallback((y: number) => {
    const d = drag.current;
    if (!d) return;
    const { peek, full } = sizesRef.current;
    const raw = d.h0 + (d.y0 - y);
    // rubber-band beyond the ends
    d.h = raw < peek ? peek - (peek - raw) * 0.3 : raw > full ? full + (raw - full) * 0.3 : raw;
    d.speed.add(y, performance.now());
    apply(d.h);
  }, []);

  const end = useCallback(() => {
    const d = drag.current;
    drag.current = null;
    rootRef.current?.classList.remove('sheet-dragging');
    if (d) setSnap(afterDrag({ from: snapRef.current, h: d.h, v: d.speed.at(performance.now()), sizes: sizesRef.current }));
  }, [setSnap]);

  // The head of the sheet (handle, tabs, the line of a lowered fact box) and a strip of the map above it: a drag
  // anywhere on it moves the sheet, a tap on the handle opens or closes it, a tap on a button in it is the button's.
  const press = useRef<{ x: number; y: number; id: number } | null>(null);
  /** when the last press was answered as a drag or a tap of the handle: its click is not one more */
  const answered = useRef(-Infinity);
  const headProps = {
    onPointerDown: (e: React.PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      answered.current = -Infinity;
      press.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = press.current;
      if (!p || e.pointerId !== p.id) return;
      if (!drag.current) {
        if (!isDrag(e.clientX - p.x, e.clientY - p.y)) return;
        // from here on the drag is the head's, also when what was pressed is hidden by it
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        start(e.clientY);
      }
      move(e.clientY);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const p = press.current;
      if (!p || e.pointerId !== p.id) return;
      press.current = null;
      if (drag.current) end();
      else if ((e.target as Element).closest('[data-sheet-toggle]') && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 24) toggle();
      else return;
      answered.current = performance.now();
    },
    onPointerCancel: () => {
      press.current = null;
      if (drag.current) end();
    },
    // the sheet has moved from under the finger: the click that follows a touch would land on what is there now
    onTouchEnd: (e: React.TouchEvent) => {
      if (e.cancelable && performance.now() - answered.current <= SAME_TAP) e.preventDefault();
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (performance.now() - answered.current > SAME_TAP) return;
      answered.current = -Infinity;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  // Pulling the content down while it is scrolled to the top drags the sheet (like iOS sheets).
  useEffect(() => {
    const el = scrollRef.current;
    if (!enabled || !el) return;
    let y0: number | null = null;
    let active = false;
    let onHead = false;
    const ts = (e: TouchEvent) => {
      y0 = e.touches[0].clientY;
      active = false;
      onHead = !!(e.target as Element | null)?.closest(HEADS);
    };
    const tm = (e: TouchEvent) => {
      if (y0 == null) return;
      const y = e.touches[0].clientY;
      if (!active) {
        // a sideways swipe (back) owns this touch
        if (el.dataset.swiping) {
          y0 = null;
          return;
        }
        const pullingDown = y - y0 > 6 && (onHead || el.scrollTop <= 0);
        const pushingUp = y0 - y > 6 && snapRef.current !== 'full' && (onHead || el.scrollTop <= 0);
        if (!pullingDown && !pushingUp) {
          if (Math.abs(y - y0) > 6) y0 = null; // normal scroll, stop watching
          return;
        }
        active = true;
        start(y);
      }
      e.preventDefault();
      move(y);
    };
    const te = () => {
      if (active) end();
      y0 = null;
      active = false;
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    el.addEventListener('touchcancel', te);
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', te);
      el.removeEventListener('touchcancel', te);
    };
  }, [enabled, start, move, end]);

  return { snap, setSnap, ensure, limit, show, restore, toggle, height: sizes[snap], rootRef, scrollRef, headProps };
}
