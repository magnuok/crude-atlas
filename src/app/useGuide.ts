import { useCallback, useState } from 'react';
import { GUIDE_STEPS, opensByItself } from '../lib/guideCore.ts';

/** The app's layer settings are written on every visit (App): a browser that has them has been here before. */
function usedBefore(): boolean | null {
  try { return localStorage.getItem('ogm.layers') !== null; } catch { return null; }
}

/** The Quick guide: which step it is on, null when closed. Must be called before the first visit's settings are written (an effect). */
export function useGuide() {
  const [guide, setGuide] = useState<{ step: number; asked: boolean } | null>(() =>
    opensByItself({ search: location.search, hash: location.hash, usedBefore: usedBefore() }) ? { step: 0, asked: false } : null);
  /** from the menu: always from the first step */
  const openGuide = useCallback(() => setGuide({ step: 0, asked: true }), []);
  const closeGuide = useCallback(() => setGuide(null), []);
  const nextStep = useCallback(() => setGuide((g) => (g && g.step < GUIDE_STEPS.length - 1 ? { ...g, step: g.step + 1 } : null)), []);
  return { guide, openGuide, closeGuide, nextStep };
}
