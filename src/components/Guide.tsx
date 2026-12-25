import { useEffect, useRef } from 'react';
import { GUIDE_STEPS } from '../lib/guideCore.ts';

interface Props {
  step: number;
  /** worded for a finger */
  touch: boolean;
  /** opened from the menu: the keyboard goes on from here. By itself it never takes the focus. */
  focus: boolean;
  onNext: () => void;
  onClose: () => void;
  /** the last step's way on to the Tour, once it is ready */
  onTour?: () => void;
}

/** The Quick guide: a small card at the foot of the map. What it is about is outlined (styles.css, `data-guide`). */
export default function Guide({ step, touch, focus, onNext, onClose, onTour }: Props) {
  const next = useRef<HTMLButtonElement>(null);
  const focusOnOpen = useRef(focus);
  useEffect(() => { if (focusOnOpen.current) next.current?.focus(); }, []);
  const s = GUIDE_STEPS[step];
  const last = step === GUIDE_STEPS.length - 1;
  return (
    <section className="guide" aria-label="Quick guide">
      <div className="guide-head">
        <span>{step + 1} of {GUIDE_STEPS.length}</span>
        <button className="guide-x" onClick={onClose} aria-label="Close the guide" title="Close">✕</button>
      </div>
      <div aria-live="polite">
        <div className="guide-title">{s.title}</div>
        <p>{touch ? s.touch : s.text}</p>
      </div>
      <div className="guide-actions">
        {!last ? <button className="btn guide-quiet" onClick={onClose}>Skip</button>
          : onTour ? <button className="btn" onClick={onTour}>Take the Tour</button> : <span />}
        <button ref={next} className="btn primary" onClick={onNext}>{last ? 'Start exploring' : 'Next ›'}</button>
      </div>
    </section>
  );
}
