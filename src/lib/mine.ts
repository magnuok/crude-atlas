import { useCallback, useEffect, useState } from 'react';
import { fillSnaps, isSaved, parseMine, removeSaved, toggleSaved, type SavedItem, type SavedKind } from './mineCore.mjs';

const KEY = 'crude-atlas.mine';

function read(): SavedItem[] {
  try {
    return parseMine(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function write(list: SavedItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode or full: kept for this visit only */
  }
}

/** The user's saved items (Mine), on this device; another tab's changes come in through the storage event. */
export function useMine() {
  const [items, setItems] = useState<SavedItem[]>(read);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setItems(read()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const update = useCallback((f: (l: SavedItem[]) => SavedItem[]) => setItems((l) => {
    const next = f(l);
    write(next);
    return next;
  }), []);
  const toggle = useCallback((item: Omit<SavedItem, 'added'>) => update((l) => toggleSaved(l, item)), [update]);
  const remove = useCallback((kind: SavedKind, id: string) => update((l) => removeSaved(l, kind, id)), [update]);
  const saved = useCallback((kind: SavedKind, id: string) => isSaved(items, kind, id), [items]);
  /** give fields saved without their figure the one now known (mineCore.fillSnaps) */
  const fill = useCallback((ids: Set<string>, valueOf: (id: string) => number | undefined) => setItems((l) => {
    const next = fillSnaps(l, ids, valueOf);
    if (next !== l) write(next);
    return next;
  }), []);
  return { items, isSaved: saved, toggle, remove, fill };
}
