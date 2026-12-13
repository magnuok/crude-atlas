import { useEffect, useRef, type RefObject } from 'react';

/** Distance (px) before the gesture's direction is decided, and the distance that goes back. */
const DECIDE = 10;
const FIRE = 70;
/** Starts this close to the left screen edge belong to the system (iOS's own back gesture). */
const EDGE = 20;
/** Things a sideways drag means something else on. */
const OWN_DRAG = '.chart, .treemap, select, input, textarea';

/** A horizontally scrollable element between the touch and the panel: its own sideways drag. */
function scrollsSideways(from: Element | null, root: HTMLElement): boolean {
  for (let n = from; n && n !== root; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/**
 * Phones: a finger dragged to the right across the panel goes back a page. The panel follows the finger
 * (not with reduced motion); it goes back past 70 px with the drag more sideways than up or down. Touch
 * events, like the sheet's own pull: pointer events are cancelled as soon as the browser starts to scroll.
 * The sheet's pull-down reads `data-swiping` to leave a sideways drag alone.
 */
export function useSwipeBack(ref: RefObject<HTMLElement | null>, { enabled, onBack }: { enabled: boolean; onBack: () => void }): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let state: 'idle' | 'deciding' | 'swiping' = 'idle';
    let x0 = 0;
    let y0 = 0;
    let dx = 0;
    let dy = 0;
    const settle = () => {
      delete el.dataset.swiping;
      if (reduce || !el.style.transform) {
        el.style.transform = '';
        return;
      }
      el.style.transition = 'transform 160ms ease-out';
      el.style.transform = '';
      window.setTimeout(() => { el.style.transition = ''; }, 170);
    };
    const ts = (e: TouchEvent) => {
      state = 'idle';
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const target = e.target as Element | null;
      if (t.clientX < EDGE || target?.closest(OWN_DRAG) || scrollsSideways(target, el)) return;
      x0 = t.clientX;
      y0 = t.clientY;
      dx = dy = 0;
      state = 'deciding';
    };
    const tm = (e: TouchEvent) => {
      if (state === 'idle') return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      dy = t.clientY - y0;
      if (state === 'deciding') {
        if (Math.hypot(dx, dy) < DECIDE) return;
        if (dx > 0 && Math.abs(dy) < dx / 2) {
          state = 'swiping';
          el.dataset.swiping = '1';
        } else {
          state = 'idle';
          return;
        }
      }
      e.preventDefault();
      if (!reduce) el.style.transform = `translateX(${Math.max(0, dx)}px)`;
    };
    const te = () => {
      if (state !== 'swiping') {
        state = 'idle';
        return;
      }
      state = 'idle';
      const back = dx > FIRE && Math.abs(dy) < dx / 2;
      settle();
      if (back) onBackRef.current();
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    const tc = () => {
      if (state === 'swiping') settle();
      state = 'idle';
    };
    el.addEventListener('touchcancel', tc);
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', te);
      el.removeEventListener('touchcancel', tc);
      delete el.dataset.swiping;
      el.style.transform = '';
    };
  }, [enabled, ref]);
}
