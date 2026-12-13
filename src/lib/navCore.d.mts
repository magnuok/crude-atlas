import type { BrowseQuery } from './browseCore.mjs';

export type NavTab = 'explore' | 'companies' | 'nearby' | 'more';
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
}

export function pageKey(s: NavState): string;
export function shouldPush(prev: NavState, next: NavState, opts?: { fromMap?: boolean }): boolean;
export function paramsFromState(s: NavState): Record<string, string>;
export function stateFromParams(params: URLSearchParams, fallback: NavState): NavState;
