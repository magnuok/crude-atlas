import type { BrowseQuery } from './browseCore.mjs';

export type NavTab = 'explore' | 'companies' | 'mine' | 'nearby' | 'more';
/** The panel as the URL describes it. */
export interface NavState {
  tab: NavTab;
  lens: string;
  /** the place: world | c:<ISO2> | b:<basin id> | view */
  where: string;
  browse: BrowseQuery | null;
  id: string | null;
  company: string | null;
  about: boolean;
  focus: string | null;
  country: string | null;
  year: number | null;
  /** the official statistics page of a reporting region (no, uk, …), or null */
  stats?: string | null;
  /** the report open over the map: a country (ISO2) or a basin (b:<id>), or null */
  report?: string | null;
  /** the panel fills the window */
  full?: boolean;
}

export function pageKey(s: NavState): string;
export function shouldPush(prev: NavState, next: NavState, opts?: { fromMap?: boolean }): boolean;
export function paramsFromState(s: NavState): Record<string, string>;
export function stateFromParams(params: URLSearchParams, fallback: NavState): NavState;
export interface UrlWriter {
  replace(state: unknown, url: string | URL): void;
  push(state: unknown, url: string | URL): void;
  cancel(): void;
  flush(): void;
}
export function createUrlWriter(
  h: Pick<History, 'pushState' | 'replaceState'>,
  opts?: { interval?: number; freshen?: (url: string | URL) => string | URL; now?: () => number; setTimeout?: (fn: () => void, ms: number) => unknown; clearTimeout?: (t: unknown) => void },
): UrlWriter;
