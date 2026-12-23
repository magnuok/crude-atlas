import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { HINTS, hint } from '../lib/glossary.ts';
import { placeHint, type HintSide } from '../lib/hintCore.ts';

/** the pointer rests this long before the first card; from one hinted element to the next there is no wait */
const OPEN_MS = 350;
/** time to move from the element onto its card */
const CLOSE_MS = 120;

const hinted = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-hint]') : null);

/**
 * The one hint card of the app. It listens for the pointer and the keyboard focus on elements with `data-hint`
 * (lib/glossary.ts) and explains the one they are on. Touch never opens it: a tap acts, it does not ask.
 */
export function HintLayer() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0;
    /** the element under the pointer, also after its card was dismissed: it does not come back until the pointer has left */
    let over: HTMLElement | null = null;
    let shown: HTMLElement | null = null;
    const show = (el: HTMLElement | null) => { window.clearTimeout(timer); shown = el; setAnchor(el); };
    const inCard = (t: EventTarget | null) => t instanceof Node && !!card.current?.contains(t);

    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (inCard(e.target)) return window.clearTimeout(timer);
      const el = hinted(e.target);
      if (el === over) {
        if (el && el === shown) window.clearTimeout(timer); // back from the card
        return;
      }
      over = el;
      window.clearTimeout(timer);
      if (el) timer = window.setTimeout(() => { if (el.isConnected) show(el); }, shown ? 0 : OPEN_MS);
      else if (shown) timer = window.setTimeout(() => show(null), CLOSE_MS);
    };
    // out of the window
    const onLeave = () => { over = null; show(null); };
    const onFocus = (e: FocusEvent) => {
      const el = hinted(e.target);
      if (el && (e.target as Element).matches(':focus-visible')) show(el);
    };
    const onBlur = (e: FocusEvent) => { if (hinted(e.target) === shown) show(null); };
    const dismiss = () => show(null);
    const onScroll = (e: Event) => { if (!inCard(e.target)) dismiss(); };

    document.addEventListener('pointerover', onOver);
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', dismiss, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', onOver);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', dismiss, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', dismiss);
    };
  }, []);

  useLayoutEffect(() => {
    if (!anchor || !card.current) return setAt(null);
    const { width, height } = card.current.getBoundingClientRect();
    setAt(placeHint(anchor.getBoundingClientRect(), { width, height }, { width: window.innerWidth, height: window.innerHeight }, (anchor.dataset.hintSide as HintSide) ?? 'below'));
  }, [anchor]);

  const h = anchor && HINTS[anchor.dataset.hint ?? ''];
  if (!h) return null;
  // screen readers have the same text on the element itself (aria-description)
  return (
    <div ref={card} className="hint-card" role="tooltip" aria-hidden style={at ?? { left: 0, top: 0, visibility: 'hidden' }}>
      <div className="hint-title">{h.title}{h.key && <kbd>{h.key}</kbd>}</div>
      <p>{h.text}</p>
      {h.example && <p className="hint-example">{h.example}</p>}
      {anchor.dataset.hintNote && <p className="hint-note">{anchor.dataset.hintNote}</p>}
    </div>
  );
}

/** A word with a hint that is not a button: dotted underline, and Tab reaches it. */
export function Term({ k, side, children }: { k: string; side?: HintSide; children: ReactNode }) {
  return <span className="term" tabIndex={0} {...hint(k, { side })}>{children}</span>;
}
