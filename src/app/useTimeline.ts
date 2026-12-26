import { useCallback, useEffect, useRef, useState } from 'react';
import { HISTORY_EVENTS, HISTORY_EVENTS_BY_ID } from '../config/historyEvents';
import { loadHistory } from '../lib/data';
import { FIRST_EVENT_YEAR, latestEventUpTo } from '../lib/history';
import { keepTrying } from '../lib/loadCore.ts';
import { OPENING_YEAR, nextStep, playPatch, timelineEnd } from '../lib/timelineCore.ts';
import type { HistoryFile, HistoryState } from '../types';
import { worldFly, type FlyTo } from './boxes';

/** How long playback lingers on a storyline event (ms) */
const EVENT_HOLD_MS = 2500;

/**
 * The History timeline: its data (loaded when `wanted`: the timeline is on, or a country report shows its production history),
 * the year and event it is at, playback and the arrow keys.
 */
export function useTimeline({ historyOn, wanted, startYear, setFlyTo, onPlay }: {
  historyOn: boolean;
  wanted: boolean;
  startYear: number;
  setFlyTo: (to: FlyTo) => void;
  onPlay: () => void;
}) {
  const [historyData, setHistoryData] = useState<HistoryFile | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [hist, setHist] = useState<HistoryState>(() => ({
    year: startYear || OPENING_YEAR,
    fuel: 'total',
    eventId: null,
    playing: false,
    speed: 2,
    follow: true,
    opening: !startYear,
  }));
  useEffect(() => {
    if (!wanted || historyData) return;
    return keepTrying(loadHistory, {
      done: (data) => {
        setHistoryData(data);
        setHistoryError(null);
        // first time the timeline opens: the story is global, so start from the whole world
        if (historyOn) setFlyTo(worldFly());
      },
      failed: (error, again) => {
        console.error('Unable to load history data', error);
        setHistoryError(`Historical production data could not be loaded. ${again ? 'Trying again …' : 'Run `npm run fetch:history` and try again.'}`);
      },
    });
  }, [historyOn, historyData, wanted, setFlyTo]);
  const timelineFrom = Math.min(FIRST_EVENT_YEAR, historyData?.from ?? FIRST_EVENT_YEAR);
  const timelineTo = timelineEnd(historyData?.to ?? new Date().getFullYear(), HISTORY_EVENTS);
  const patchHist = useCallback((patch: Partial<HistoryState>) => setHist((h) => ({ ...h, ...(patch.year != null ? { opening: false } : {}), ...patch })), []);
  const activeEvent = (hist.eventId ? HISTORY_EVENTS_BY_ID.get(hist.eventId) : undefined) ?? latestEventUpTo(hist.year);
  // playback: one year per tick, lingering on every storyline event (and flying there when following)
  const histRef = useRef(hist);
  histRef.current = hist;
  useEffect(() => {
    if (!historyOn || !hist.playing) return;
    // the story card should be visible while the story plays
    onPlay();
    let timer = 0;
    const tick = () => {
      const h = histRef.current;
      const step = nextStep(h, timelineTo, HISTORY_EVENTS);
      if (!step) {
        setHist((x) => ({ ...x, playing: false }));
        return;
      }
      const { year, event } = step;
      if (event && h.follow) setFlyTo({ bbox: [event.lon, event.lat, event.lon, event.lat], key: Date.now(), zoom: event.zoom ?? 4.5 });
      setHist((x) => ({ ...x, year, eventId: event?.id ?? null }));
      timer = window.setTimeout(tick, 1000 / h.speed + (event ? EVENT_HOLD_MS : 0));
    };
    timer = window.setTimeout(tick, 1000 / hist.speed);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyOn, hist.playing, timelineTo]);
  useEffect(() => {
    if (!historyOn) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, select, textarea, button, a')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const step = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1);
        setHist((h) => ({ ...h, year: Math.min(timelineTo, Math.max(timelineFrom, h.year + step)), eventId: null, playing: false, opening: false }));
        e.preventDefault();
      } else if (e.key === ' ') {
        setHist((h) => ({ ...h, ...playPatch(h, timelineFrom, timelineTo) }));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [historyOn, timelineFrom, timelineTo]);
  const reloadHistory = useCallback(() => setHistoryData(null), []);
  return { historyData, historyError, reloadHistory, hist, setHist, patchHist, activeEvent, timelineFrom, timelineTo };
}
