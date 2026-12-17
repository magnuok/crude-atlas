/**
 * "Mine": what the user has saved – fields and other infrastructure, companies, countries, tankers and spots on
 * the map. Kept on the device (localStorage); this is the plain logic, the hook is in mine.ts. Types in mineCore.d.mts.
 */

export const MINE_MAX = 200;
/** the kinds, in the order the Mine panel lists them */
export const MINE_KINDS = ['feature', 'company', 'country', 'vessel', 'place'];

const same = (x, kind, id) => x.kind === kind && x.id === id;

export function isSaved(list, kind, id) {
  return list.some((x) => same(x, kind, id));
}

export function removeSaved(list, kind, id) {
  return list.filter((x) => !same(x, kind, id));
}

/** Saved → removed; not saved → first in the list (the oldest go past MINE_MAX). */
export function toggleSaved(list, item, now = Date.now()) {
  if (isSaved(list, item.kind, item.id)) return removeSaved(list, item.kind, item.id);
  return [{ ...item, added: now }, ...list].slice(0, MINE_MAX);
}

const str = (v) => typeof v === 'string' && v.length > 0;
const num = (v) => typeof v === 'number' && Number.isFinite(v);

/** What localStorage holds, read leniently: whatever is not a valid item is left out, never an error. */
export function parseMine(raw) {
  let data;
  try {
    data = JSON.parse(raw ?? 'null');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out = [];
  const seen = new Set();
  for (const x of data) {
    if (out.length >= MINE_MAX) break;
    if (!x || typeof x !== 'object' || !MINE_KINDS.includes(x.kind) || !str(x.id) || !str(x.name)) continue;
    const key = `${x.kind}:${x.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const item = { kind: x.kind, id: x.id, name: x.name, added: num(x.added) ? x.added : 0 };
    for (const k of ['sub', 'fk', 'region', 'country']) if (str(x[k])) item[k] = x[k];
    if (Array.isArray(x.bbox) && x.bbox.length === 4 && x.bbox.every(num)) item.bbox = x.bbox;
    if (num(x.snap)) item.snap = x.snap;
    out.push(item);
  }
  return out;
}

/** The saved items by kind, in MINE_KINDS order, without empty groups. */
export function groupMine(list) {
  return MINE_KINDS.map((kind) => ({ kind, items: list.filter((x) => x.kind === kind) })).filter((g) => g.items.length);
}

/** Relative change from `then` to `now` (0.04 = +4 %); null when either is unknown or `then` is not positive. */
export function changeSince(then, now) {
  if (!num(then) || !num(now) || then <= 0) return null;
  return now / then - 1;
}

/**
 * A field saved before the field numbers were loaded has no `snap`: give the ones saved in this visit (`ids`)
 * their figure once it is known. The same list when nothing changes.
 */
export function fillSnaps(list, ids, valueOf) {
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
export function savedEntry(item) {
  const e = { id: item.id, name: item.name, kind: item.fk ?? 'field', region: item.region ?? '', country: item.country ?? '', sub: '', weight: 0, key: '' };
  return item.bbox ? { ...e, bbox: item.bbox } : e;
}
