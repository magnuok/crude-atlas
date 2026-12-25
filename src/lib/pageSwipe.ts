import { useEffect, useRef, type RefObject } from 'react';
import { createSpeed } from './sheetCore.ts';
import { axisOf, isEdge, progress, turns } from './swipeCore.ts';

/** Things a sideways drag means something else on. */
const OWN_DRAG = '.chart, .treemap, select, input, textarea';
/** ms the page takes to leave, and the next one to come in */
const OUT = 150;
const IN = 180;
/** ms to wait for the browser's history, which answers later */
const ANSWER = 120;

/** A horizontally scrollable element between the touch and the panel: its own sideways drag. */
function scrollsSideways(from: Element | null, root: HTMLElement): boolean {
  for (let n = from; n && n !== root; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}

/**
 * Phones: a finger dragged to the right across the panel goes back a page, to the left forward to the one just left
 * (null: no such page, the touch is not taken). The page follows the finger and slides out – not with reduced motion.
 * Its parent gets `data-swiping` (back | forward), `data-turns` once letting go turns the page, and `--swipe` (0–1),
 * for the label that says where to (SwipeLabel). Touch events, like the sheet's own pull: pointer events are cancelled
 * as soon as the browser starts to scroll. Both ask axisOf whose touch it is.
 */
export function usePageSwipe(ref: RefObject<HTMLElement | null>, { enabled, onBack, onForward }: { enabled: boolean; onBack: (() => void) | null; onForward: (() => void) | null }): void {
  const to = useRef({ onBack, onForward });
  to.current = { onBack, onForward };
  useEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!enabled || !el || !box) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let state: 'idle' | 'deciding' | 'swiping' | 'leaving' = 'idle';
    let x0 = 0;
    let y0 = 0;
    let dx = 0;
    let dy = 0;
    /** 1: to the right, back; -1: to the left, forward */
    let dir = 1;
    let speed = createSpeed();
    /** what is still to come of the slide; called off by the next touch, or when the panel closes */
    let timer = 0;
    let stopWaiting = () => {};
    const place = (transform: string, transition = '', opacity = '') => Object.assign(el.style, { transform, transition, opacity });
    const unlabel = () => {
      delete box.dataset.swiping;
      delete box.dataset.turns;
      box.style.removeProperty('--swipe');
    };
    const callOff = () => {
      window.clearTimeout(timer);
      stopWaiting();
      unlabel();
      place('');
    };
    /** the page (back) to its place */
    const settle = () => {
      unlabel();
      if (reduce) return place('');
      place('', `transform ${IN}ms ease-out, opacity ${IN}ms ease-out`);
      timer = window.setTimeout(() => place(''), IN + 10);
    };
    const enter = () => {
      state = 'idle';
      if (reduce) return callOff();
      place(`translateX(${-dir * 60}px)`, '', '0');
      // the browser has to see the start before it can move from there
      void el.offsetWidth;
      settle();
    };
    const turn = () => {
      state = 'leaving';
      const go = dir > 0 ? to.current.onBack : to.current.onForward;
      const leave = () => {
        // the history answers with a popstate, a page's own parent at once: in both cases the next page is drawn by then
        const answered = () => {
          window.clearTimeout(timer);
          stopWaiting();
          timer = window.setTimeout(enter, 32);
        };
        stopWaiting = () => window.removeEventListener('popstate', answered);
        window.addEventListener('popstate', answered);
        timer = window.setTimeout(answered, ANSWER);
        go?.();
      };
      if (reduce) return leave();
      place(`translateX(${dir * el.clientWidth}px)`, `transform ${OUT}ms ease-in`);
      timer = window.setTimeout(leave, OUT);
    };

    const ts = (e: TouchEvent) => {
      if (state === 'leaving') return;
      if (e.touches.length !== 1) {
        if (state === 'swiping') settle();
        state = 'idle';
        return;
      }
      callOff();
      state = 'idle';
      const t = e.touches[0];
      const target = e.target as Element | null;
      if (isEdge(t.clientX, window.innerWidth) || target?.closest(OWN_DRAG) || scrollsSideways(target, el)) return;
      x0 = t.clientX;
      y0 = t.clientY;
      dx = dy = 0;
      speed = createSpeed();
      speed.add(x0, performance.now());
      state = 'deciding';
    };
    const tm = (e: TouchEvent) => {
      if (state !== 'deciding' && state !== 'swiping') return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      dy = t.clientY - y0;
      speed.add(t.clientX, performance.now());
      if (state === 'deciding') {
        const axis = axisOf(dx, dy);
        if (!axis) return;
        dir = dx > 0 ? 1 : -1;
        if (axis === 'y' || !(dir > 0 ? to.current.onBack : to.current.onForward)) {
          state = 'idle';
          return;
        }
        state = 'swiping';
        box.dataset.swiping = dir > 0 ? 'back' : 'forward';
      }
      if (e.cancelable) e.preventDefault();
      const along = Math.max(0, dx * dir);
      box.style.setProperty('--swipe', String(progress(along)));
      if (progress(along) === 1) box.dataset.turns = '1';
      else delete box.dataset.turns;
      if (!reduce) place(`translateX(${dir * along}px)`);
    };
    const te = () => {
      if (state === 'leaving') return;
      const swiped = state === 'swiping';
      state = 'idle';
      if (!swiped) return;
      // createSpeed counts towards smaller numbers: to the left
      const v = -dir * speed.at(performance.now());
      if (turns({ along: dx * dir, across: dy, v })) turn();
      else settle();
    };
    const tc = () => {
      if (state === 'swiping') settle();
      if (state !== 'leaving') state = 'idle';
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', te);
    el.addEventListener('touchcancel', tc);
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', te);
      el.removeEventListener('touchcancel', tc);
      callOff();
    };
  }, [enabled, ref]);
}
