/**
 * Ranking of the search box. Tests in scripts/search.test.mjs.
 * It runs on every key press over ~40,000 names, so each step stays linear in the number of matches.
 */


/**
 * How well a name (normalised) fits the query: exact name first, then names starting with it, then words starting
 * with it, then anywhere; -1 = no match. A single letter only matches the start of a name.
 */
export function matchRank(key: string, s: string): number {
  if (s.length === 1) return key === s ? 0 : key.startsWith(s) ? 10 : -1;
  const i = key.indexOf(s);
  if (i < 0) return -1;
  if (key === s) return 0;
  if (i === 0) return 10;
  return /[\s\-–(/]/.test(key[i - 1]) ? 20 : 30;
}

/** As matchRank; an entry can also be found by other words (`also`: a licence number, an operator), after every name. */
export function matchEntry(key: string, also: string | undefined, s: string): number {
  const r = matchRank(key, s);
  if (r >= 0 || !also || s.length === 1) return r;
  const other = matchRank(also, s);
  return other < 0 ? -1 : 40 + other;
}

const collator = new Intl.Collator('en');
/** Best score first, then by name. */
export const byScore = (a: { score: number; name: string }, b: { score: number; name: string }): number => a.score - b.score || collator.compare(a.name, b.name);

/**
 * Several features with the same kind, name and country close together read as one place: the flare sites
 * of one field's platforms ("Flaring – Statfjord" ×4), the legs of one pipeline. Keep the best-ranked one and
 * say how many there are; same-named features far apart (≥ ~50 km) stay separate results.
 * `centre(r)` → [lon, lat] or null (a result without a place is never merged).
 */
export function mergeNearby<T extends { kind: string; name: string; sub: string }>(sorted: T[], centre: (r: T) => number[] | null): T[] {
  type Kept = { r: T; c?: number[]; n: number };
  const kept: Kept[] = [];
  const byName = new Map<string, { c: number[]; r: T; n: number }[]>(); // only same-named results can be twins
  for (const r of sorted) {
    const c = centre(r);
    if (!c) { kept.push({ r, n: 1 }); continue; }
    const key = `${r.kind}\n${r.name}\n${r.sub}`;
    const same = byName.get(key);
    const twin = same?.find((k) => Math.abs(k.c[0] - c[0]) < 0.8 && Math.abs(k.c[1] - c[1]) < 0.45);
    if (twin) { twin.n++; continue; }
    const k = { r, c, n: 1 };
    kept.push(k);
    if (same) same.push(k);
    else byName.set(key, [k]);
  }
  return kept.map(({ r, n }) => (n > 1 ? { ...r, sub: [r.sub, `${n} sites`].filter(Boolean).join(' · ') } : r));
}

const PRICE_WORDS = ['price', 'prices', 'oil price', 'oil prices', 'gas price', 'gas prices', 'lng price', 'lng prices', 'brent price', 'wti price', 'crude price', 'price of oil', 'price of gas', 'henry hub'];
/** Asked for whole only: "gas co…" is the start of a hundred companies. TTF is the gas price of Europe. */
const PRICE_ALSO = ['ttf', 'oil cost', 'oil costs', 'gas cost', 'gas costs', 'cost of oil', 'cost of gas', 'cost of a barrel', 'barrel price', 'price of a barrel'];
const PRICE_HISTORY = ['inflation', 'price history', 'oil price history', 'gas price history', 'historic oil price', 'historic oil prices', 'historical oil prices', 'inflation adjusted oil price'];
/** How well a search asks for the prices through history, as matchRank. */
export const priceHistoryMatch = (s: string): number => (PRICE_HISTORY.includes(s) ? 0 : s.length >= 4 && 'inflation'.startsWith(s) ? 10 : -1);
/** How well a search asks for the prices, as matchRank. Brent is a field too, and "gas" is in a thousand names: only the whole word, or the start of "gas price". */
export function pricesMatch(s: string): number {
  if (s === 'brent' || s === 'wti' || PRICE_WORDS.includes(s) || PRICE_ALSO.includes(s)) return 0;
  const begun = s.length >= 4 && (/ \S/.test(s) || 'prices'.startsWith(s) || 'henry hub'.startsWith(s));
  return begun && PRICE_WORDS.some((w) => w.startsWith(s)) ? 10 : -1;
}
