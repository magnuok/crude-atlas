import { useCallback, useEffect, useRef, useState } from 'react';
import { keepTrying } from '../lib/loadCore.ts';
import { loadSearchMain, loadSearchMore, type SearchEntry } from '../lib/search';
import type { TileIndex } from '../lib/tiles';

/** The global search index, loaded once the search box has been used (`want`): the main entries first, then the rest. */
export function useSearchIndex(tileIndex: TileIndex | null) {
  const [entries, setEntries] = useState<SearchEntry[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  /** the search box has been used */
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (!wanted || !tileIndex) return;
    let active = true;
    setLoadingMore(true);
    const stop = keepTrying(async () => {
      const main = await loadSearchMain(tileIndex);
      if (active) setEntries(main);
      return [...main, ...(await loadSearchMore(tileIndex))];
    }, {
      done: (all) => { setEntries(all); setLoadingMore(false); },
      failed: (_, again) => { if (!again) setLoadingMore(false); },
    });
    return () => { active = false; stop(); };
  }, [wanted, tileIndex]);
  const want = useCallback(() => setWanted(true), []);
  return { entries, entriesRef, loadingMore, want };
}
