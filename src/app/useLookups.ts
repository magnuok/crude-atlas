import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { keepTrying, loadMap } from '../lib/loadCore.ts';
import { searchEntry } from '../lib/search';
import { loadLookup, lookupFeature, type TileIndex } from '../lib/tiles';
import type { BaseProps, ViewStats } from '../types';
import { bbox, regionOfId, type FlyTo } from './boxes';

/**
 * The full properties of features, by id (`index`): the lookup file of a region is fetched when one of its features is opened.
 * A feature picked before its lookup is in waits in `pendingFly`, and the map flies there once it is.
 */
export function useLookups({ tileIndex, selectedId, viewRef, setFlyTo }: {
  tileIndex: TileIndex | null;
  selectedId: string | null;
  viewRef: RefObject<ViewStats | null>;
  setFlyTo: (to: FlyTo) => void;
}) {
  const index = useRef(new Map<string, GeoJSON.Feature>());
  const [indexVersion, setIndexVersion] = useState(0);
  const pendingFly = useRef<string | null>(selectedId);
  /** props of the feature last clicked on the map / picked in search – shown until the lookup with all properties is in */
  const clicked = useRef<BaseProps | null>(null);
  const loadedLookups = useRef(new Set<string>());
  /** Rejects when a file did not come and is worth another try; the ones that came are in use. */
  const ensureLookups = useCallback(async (regions: string[], wells = false) => {
    if (!tileIndex) return;
    const loaded = loadedLookups.current;
    const wanted = regions.flatMap((r) => [r, ...(wells ? [`${r}.wells`] : [])]).filter((k) => !loaded.has(k) && k in tileIndex.lookupBytes);
    if (!wanted.length) return;
    const { loaded: lists, error } = await loadMap(wanted, (k) => loadLookup(tileIndex, k.replace(/\.wells$/, ''), k.endsWith('.wells')));
    if (loadedLookups.current !== loaded) return; // another data version meanwhile
    // someone else may have asked for the same file and been first
    const fresh = Object.entries(lists).filter(([k]) => !loaded.has(k));
    if (fresh.length) {
      for (const [k, list] of fresh) {
        loaded.add(k);
        for (const rec of list) index.current.set(rec.p.id, lookupFeature(rec));
      }
      setIndexVersion((v) => v + 1);
      if (pendingFly.current && index.current.has(pendingFly.current)) {
        const f = index.current.get(pendingFly.current)!;
        pendingFly.current = null;
        // a shared link jumps straight there; later picks fly
        setFlyTo({ bbox: bbox(f.geometry), key: Date.now(), instant: !viewRef.current });
      }
    }
    if (error) throw error;
  }, [tileIndex, viewRef, setFlyTo]);
  useEffect(() => {
    loadedLookups.current = new Set();
    index.current.clear();
  }, [tileIndex]);
  // the selected feature's region (OGIM / flaring ids: from the clicked props or the search index)
  useEffect(() => {
    if (!selectedId || !tileIndex) return;
    const well = selectedId.includes('-wellbore-');
    const direct = (clicked.current?.id === selectedId && typeof clicked.current.region === 'string' ? clicked.current.region : null) ?? regionOfId(selectedId);
    return keepTrying(async () => {
      const region = direct ?? (await searchEntry(tileIndex, selectedId))?.region;
      if (region) await ensureLookups([region], well);
    });
  }, [selectedId, tileIndex, ensureLookups]);
  return { index, indexVersion, pendingFly, clicked, ensureLookups };
}
