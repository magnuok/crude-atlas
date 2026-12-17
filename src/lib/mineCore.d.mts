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
export const MINE_MAX: 200;
export const MINE_KINDS: SavedKind[];
export function isSaved(list: SavedItem[], kind: SavedKind, id: string): boolean;
export function toggleSaved(list: SavedItem[], item: Omit<SavedItem, 'added'>, now?: number): SavedItem[];
export function removeSaved(list: SavedItem[], kind: SavedKind, id: string): SavedItem[];
export function parseMine(raw: string | null): SavedItem[];
export function groupMine(list: SavedItem[]): { kind: SavedKind; items: SavedItem[] }[];
export function changeSince(then: number | undefined, now: number | undefined): number | null;
export function fillSnaps(list: SavedItem[], ids: Set<string>, valueOf: (id: string) => number | undefined): SavedItem[];
export function savedEntry(item: SavedItem): { id: string; name: string; kind: string; region: string; country: string; sub: string; weight: number; key: string; bbox?: [number, number, number, number] };
