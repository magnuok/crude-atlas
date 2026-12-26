import { useCallback, useEffect, useRef, useState } from 'react';
import { createUrlWriter, openedFrom, pageKey, paramsFromState, shouldPush, stateFromParams, type NavEntry, type NavState } from '../lib/navCore.ts';

const depthNow = (): number => {
  const st = history.state as NavEntry | null;
  return st?.ca && typeof st.depth === 'number' ? st.depth : 0;
};

/**
 * The panel in the URL, so it can be shared (the camera is in #map=), and its pages in the browser's history:
 * a new page is pushed, so the system's back, the browser's back and the panel's "←" all go back to it; a change
 * within a page (sort, place, a map click from one feature to the next) replaces. `restore` shows the page the URL
 * names, after the browser's back or forward.
 */
export function useUrlState(navState: NavState, restore: (s: ReturnType<typeof stateFromParams>) => void) {
  const navRef = useRef(navState);
  navRef.current = navState;
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  const prevNav = useRef<NavState | null>(null);
  /** where in this visit's pages we are, and the last of them: past it there is nothing to go forward to. After a reload that is not known. */
  const [at, setAt] = useState(() => ({ depth: depthNow(), last: depthNow() }));
  /** what each page was called, by depth */
  const names = useRef<string[]>([]);
  /** the next change was a click on the map (feature → feature replaces) */
  const lastPickFromMap = useRef(false);
  /** the next change restores or goes back to a page: replace, never push */
  const replaceNext = useRef(false);
  /** history writes that cannot fail the app, a run of replaces (the timeline's years) coalesced */
  const [urlWriter] = useState(() =>
    createUrlWriter(history, {
      // the map writes its camera into #map= by itself – a delayed write keeps the current one
      freshen: (url) => {
        const u = new URL(url, location.href);
        u.hash = location.hash;
        return u;
      },
    }),
  );
  useEffect(() => {
    const u = new URL(location.href);
    u.search = new URLSearchParams(paramsFromState(navState)).toString();
    const st = history.state as NavEntry | null;
    const depth = depthNow();
    const prev = prevNav.current;
    if (prev && !replaceNext.current && u.search !== location.search && shouldPush(prev, navState, { fromMap: lastPickFromMap.current })) {
      urlWriter.push({ ca: true, depth: depth + 1, from: pageKey(prev) }, u);
      setAt({ depth: depth + 1, last: depth + 1 });
    } else urlWriter.replace({ ca: true, depth, from: st?.from }, u);
    prevNav.current = navState;
    replaceNext.current = false;
    lastPickFromMap.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navState.id, navState.company, navState.where, navState.country, navState.trade, navState.prices, navState.tab, navState.lens, navState.year, navState.about, navState.browse, navState.stats, navState.report, navState.of, navState.full]);
  /** What the page is called, for the label of a swipe back or forward to it. In an effect: the one above may have opened a new entry for it. */
  const namePage = useCallback((name: string) => { names.current[depthNow()] = name; }, []);
  // the browser's back and forward: the page the URL names (the map stays where it is)
  useEffect(() => {
    const onPop = () => {
      // a replace still waiting belongs to the entry the browser has left
      urlWriter.cancel();
      const depth = depthNow();
      setAt((a) => ({ depth, last: Math.max(a.last, depth) }));
      const s = stateFromParams(new URLSearchParams(location.search), navRef.current);
      replaceNext.current = true;
      // a popstate that changes nothing leaves no effect run to clear the mark
      requestAnimationFrame(() => { replaceNext.current = false; });
      restoreRef.current(s);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [urlWriter]);
  /**
   * A panel "←": back in the browser's history when the page came from this visit; on the page a link opened,
   * `parent` (what "←" did before), in place of the link's entry so the system's back still leaves the site.
   */
  const goBack = useCallback((parent: () => void) => {
    const st = history.state as NavEntry | null;
    if (st?.ca && (st.depth ?? 0) > 0) {
      urlWriter.flush();
      history.back();
      return;
    }
    replaceNext.current = true;
    parent();
  }, [urlWriter]);
  /** A "←" that names its page: back in the history only when that page is the one before, else `open` it. */
  const goBackTo = useCallback((target: NavState, open: () => void) => {
    const st = history.state as NavEntry | null;
    if ((st?.depth ?? 0) > 0 && !openedFrom(st, target)) open();
    else goBack(open);
  }, [goBack]);
  /** Forward to the page just gone back from; null when there is none. */
  const forward = at.depth < at.last ? { name: names.current[at.depth + 1] ?? 'Forward', go: () => { urlWriter.flush(); history.forward(); } } : null;
  /** what the page behind this one in the history was called, if it was seen in this visit */
  const behind = at.depth > 0 ? names.current[at.depth - 1] : undefined;
  return { goBack, goBackTo, replaceNext, lastPickFromMap, forward, behind, namePage };
}
