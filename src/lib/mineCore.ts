/**
 * "Mine": what the user has saved – fields and other infrastructure, companies, countries, tankers and spots on
 * the map. Kept on the device (localStorage); this is the plain logic, the hook is in mine.ts.
 */
import { currentCompany } from '../../shared/companyGroups.ts';

export type SavedKind = 'feature' | 'company' | 'country' | 'vessel' | 'place';

export interface SavedItem {
  kind: SavedKind;
  id: string;
  name: string;
  sub?: string;
  /** the feature's kind (field, facility …), for features */
  fk?: string;
  bbox?: [number, number, number, number];
  region?: string;
  country?: string;
  added: number;
  /** the figure when saved (MSm³/yr): a field's oe12, a company's equity12 */
  snap?: number;
}

export const MINE_MAX = 200;
/** the kinds, in the order the Mine panel lists them */
export const MINE_KINDS: SavedKind[] = ['feature', 'company', 'country', 'vessel', 'place'];

const same = (x: SavedItem, kind: SavedKind, id: string) => x.kind === kind && x.id === id;

export function isSaved(list: SavedItem[], kind: SavedKind, id: string): boolean {
  return list.some((x) => same(x, kind, id));
}

export function removeSaved(list: SavedItem[], kind: SavedKind, id: string): SavedItem[] {
  return list.filter((x) => !same(x, kind, id));
}

/** Saved → removed; not saved → first in the list (the oldest go past MINE_MAX). */
export function toggleSaved(list: SavedItem[], item: Omit<SavedItem, 'added'>, now: number = Date.now()): SavedItem[] {
  if (isSaved(list, item.kind, item.id)) return removeSaved(list, item.kind, item.id);
  return [{ ...item, added: now }, ...list].slice(0, MINE_MAX);
}

const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** What localStorage holds, read leniently: whatever is not a valid item is left out, never an error. */
export function parseMine(raw: string | null): SavedItem[] {
  let data;
  try {
    data = JSON.parse(raw ?? 'null');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: SavedItem[] = [];
  const seen = new Set();
  for (const x of data) {
    if (out.length >= MINE_MAX) break;
    if (!x || typeof x !== 'object' || !MINE_KINDS.includes(x.kind) || !str(x.id) || !str(x.name)) continue;
    // a company that is part of another one now (Coterra → Devon): that one, its old figure would not compare
    const now = x.kind === 'company' ? currentCompany(x.id) : null;
    const moved = now && now.id !== x.id;
    const [id, name] = moved ? [now.id, now.name] : [x.id, x.name];
    const key = `${x.kind}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const item: SavedItem = { kind: x.kind, id, name, added: num(x.added) ? x.added : 0 };
    for (const k of ['sub', 'fk', 'region', 'country'] as const) if (str(x[k]) && !(moved && k === 'sub')) item[k] = x[k];
    if (Array.isArray(x.bbox) && x.bbox.length === 4 && x.bbox.every(num)) item.bbox = x.bbox;
    if (num(x.snap) && !moved) item.snap = x.snap;
    out.push(item);
  }
  return out;
}

/** The saved items by kind, in MINE_KINDS order, without empty groups. */
export function groupMine(list: SavedItem[]): { kind: SavedKind; items: SavedItem[] }[] {
  return MINE_KINDS.map((kind) => ({ kind, items: list.filter((x) => x.kind === kind) })).filter((g) => g.items.length);
}

/** Relative change from `then` to `now` (0.04 = +4 %); null when either is unknown or `then` is not positive. */
export function changeSince(then: number | undefined, now: number | undefined): number | null {
  if (!num(then) || !num(now) || then <= 0) return null;
  return now / then - 1;
}

/**
 * A field saved before the field numbers were loaded has no `snap`: give the ones saved in this visit (`ids`)
 * their figure once it is known. The same list when nothing changes.
 */
export function fillSnaps(list: SavedItem[], ids: Set<string>, valueOf: (id: string) => number | undefined): SavedItem[] {
  if (!ids.size) return list;
  let changed = false;
  const out = list.map((x) => {
    if (x.kind !== 'feature' || !ids.has(x.id) || num(x.snap)) return x;
    const v = valueOf(x.id);
    if (!num(v)) return x;
    changed = true;
    return { ...x, snap: v };
  });
  return changed ? out : list;
}

/** A saved feature as the entry search picks (its box only when it was saved with one). */
export function savedEntry(item: SavedItem): { id: string; name: string; kind: string; region: string; country: string; sub: string; weight: number; key: string; bbox?: [number, number, number, number] } {
  const e = { id: item.id, name: item.name, kind: item.fk ?? 'field', region: item.region ?? '', country: item.country ?? '', sub: '', weight: 0, key: '' };
  return item.bbox ? { ...e, bbox: item.bbox } : e;
}
