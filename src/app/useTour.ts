import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TOUR_STEP_MS, stepTour, tourStops } from '../lib/tourCore.ts';
import type { BasinsFile } from '../map/basins';
import { worldBbox, worldFly, type FlyTo } from './boxes';

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The Tour of the largest basins: its stops, the flights between them, and its keys. `onStart` clears the way (lens, selection). */
export function useTour({ basins, onLoad, onStart, setFlyTo }: {
  basins: BasinsFile | null;
  onLoad: boolean;
  onStart: () => void;
  setFlyTo: (to: FlyTo) => void;
}) {
  /** the Tour: which stop, playing or paused; null when not touring. ?tour starts it once the basins are in. */
  const [tour, setTour] = useState<{ i: number; playing: boolean } | null>(null);
  const tourOnLoad = useRef(onLoad);
  const touring = !!tour;
  const stops = useMemo(() => (basins ? tourStops(basins.basins, { world: worldBbox() }) : []), [basins]);
  /** Not before the basins are in: a tour needs two stops. */
  const startTour = useCallback(() => {
    if (stops.length < 2) return;
    onStart();
    setTour({ i: 0, playing: true });
  }, [stops.length, onStart]);
  const endTour = useCallback(() => {
    setTour(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (tourOnLoad.current && stops.length >= 2) {
      tourOnLoad.current = false;
      startTour();
    }
  }, [stops.length, startTour]);
  // fly to the stop: the whole world first, then each basin
  useEffect(() => {
    if (!tour) return;
    const stop = stops[tour.i];
    if (!stop) return;
    if (stop.world) setFlyTo({ ...worldFly(), instant: reducedMotion() });
    else setFlyTo({ bbox: stop.bbox, key: Date.now(), instant: reducedMotion() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour?.i, touring]);
  useEffect(() => {
    if (!tour?.playing || stops.length < 2) return;
    const t = window.setTimeout(() => setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, 1) } : x)), TOUR_STEP_MS);
    return () => window.clearTimeout(t);
  }, [tour?.i, tour?.playing, stops.length]);
  useEffect(() => {
    if (!touring) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endTour();
      else if (e.key === 'ArrowRight') setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, 1) } : x));
      else if (e.key === 'ArrowLeft') setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, -1) } : x));
      else if (e.key === ' ') {
        e.preventDefault();
        setTour((x) => (x ? { ...x, playing: !x.playing } : x));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [touring, endTour, stops.length]);
  /** To the next (1) or previous (-1) stop. */
  const step = (by: 1 | -1) => setTour((x) => (x ? { ...x, i: stepTour(x.i, stops.length, by) } : x));
  const togglePlaying = () => setTour((x) => (x ? { ...x, playing: !x.playing } : x));
  return { tour, touring, stops, startTour, endTour, step, togglePlaying };
}
