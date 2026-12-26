/**
 * The panel's state in the URL, and which changes are a new page (pushed to the browser's history, so the
 * system's back goes back to it) or the same page changed (replaced).
 */
import { queryFromParams, queryToParams } from '../../shared/browseCore.ts';
import { normalizeLens } from '../../shared/lensCore.ts';
import { isTradeRegion } from './tradeCore.ts';
import type { BrowseQuery } from '../../shared/browseCore.ts';

export type NavTab = 'explore' | 'companies' | 'mine' | 'nearby' | 'insights' | 'more';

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
  /** the region open in Energy & trade (tradeCore TRADE_REGIONS), also behind a country opened from it; or null */
  trade?: string | null;
  /** the Prices page of Energy & trade; a country or region that is open wins over it */
  prices?: boolean;
  year: number | null;
  /** the official statistics page of a reporting region (no, uk, …), or null */
  stats?: string | null;
  /** the report open over the map: a country (ISO2) or a basin (b:<id>), or null */
  report?: string | null;
  /** the country Insights is about (ISO3); null: the world */
  of?: string | null;
  /** the panel fills the window */
  full?: boolean;
}

export interface UrlWriter {
  replace(state: unknown, url: string | URL): void;
  push(state: unknown, url: string | URL): void;
  cancel(): void;
  flush(): void;
}

const PLACE = /^(world|view|c:[A-Z]{2}|b:[a-z0-9-]+)$/;
/** The open list, when the panel shows one. */
const openList = (s: NavState) => (s.tab === 'explore' && s.lens === 'oilgas' ? s.browse : null);

/** The Prices page is what shows. */
const onPrices = (s: NavState) => s.lens === 'energy' && !s.country && !s.trade && !!s.prices;
/** What makes a page: tab, lens, the open list (or the start page, or the official statistics), the Energy & trade region or country, the feature, the company, About data, a country report, the panel as a full page. */
export function pageKey(s: NavState): string {
  const browse = openList(s);
  const list = browse ? `${browse.what}:${browse.type ?? ''}` : s.stats && s.tab === 'explore' ? `stats:${s.stats}` : 'start';
  const country = s.lens === 'energy' ? s.country ?? s.trade ?? (onPrices(s) ? 'prices' : '') : '';
  // Saved and Near me are the two halves of Mine: switching between them is not a new page
  return [s.tab === 'nearby' ? 'mine' : s.tab === 'insights' ? `insights:${s.of ?? ''}` : s.tab, s.lens, list, country, s.id ?? '', s.company ?? '', s.about ? 'about' : '', s.report ? `report:${s.report}` : '', s.full ? 'full' : ''].join('|');
}

/** A new page → push; the same page changed (sort, filter, place, camera) → replace. A map click from one feature to the next replaces too. */
export function shouldPush(prev: NavState, next: NavState, opts: { fromMap?: boolean } = {}): boolean {
  if (pageKey(prev) === pageKey(next)) return false;
  if (opts.fromMap && prev.id && next.id && pageKey({ ...prev, id: next.id }) === pageKey(next)) return false;
  return true;
}

/** What the browser's history keeps with a page: how many pages of this visit are behind it, and which one it was opened from. */
export interface NavEntry { ca?: boolean; depth?: number; /** pageKey */ from?: string }
/** The page before this one in the history is `target`. */
export const openedFrom = (entry: NavEntry | null, target: NavState): boolean => !!entry?.ca && entry.from === pageKey(target);

/** The URL parameters of a state (keys with nothing to say are left out). */
export function paramsFromState(s: NavState): Record<string, string> {
  const p: Record<string, string> = {};
  const browse = openList(s);
  if (s.id) p.id = s.id;
  if (s.company) p.company = s.company;
  if (s.focus) p.focus = s.focus;
  if (s.lens === 'energy' && s.country) p.country = s.country;
  if (s.lens === 'energy' && s.trade) p.trade = s.trade;
  if (onPrices(s)) p.prices = '1';
  if (s.lens === 'history' && s.year != null) p.year = String(s.year);
  // History and a country carry their lens in ?year= / ?country=
  if (s.lens !== 'oilgas' && s.lens !== 'history' && !(s.lens === 'energy' && s.country)) p.lens = s.lens;
  // the list's place is the panel's place (written once, below)
  if (browse) Object.assign(p, queryToParams({ ...browse, where: 'world' }));
  if (s.where && s.where !== 'world') p.where = s.where;
  if (s.stats && s.tab === 'explore' && !browse) p.stats = s.stats;
  if (s.report) p.report = s.report;
  if (s.full) p.full = '1';
  if (s.about) p.tab = 'data';
  else if (s.tab !== 'explore') p.tab = s.tab;
  if (!s.about && s.tab === 'insights' && s.of) p.of = s.of;
  return p;
}

/** The state a URL describes; what it leaves out comes from `fallback`. */
export function stateFromParams(params: URLSearchParams, fallback: NavState): NavState {
  const lens = params.get('lens') ? normalizeLens(params.get('lens'))
    : params.get('country') || params.get('trade') || params.get('tab') === 'countries' ? 'energy'
    : params.get('year') || params.get('tab') === 'history' ? 'history'
    : 'oilgas';
  const t = params.get('tab');
  const tab = params.get('company') || t === 'companies' ? 'companies' : t === 'nearby' || t === 'more' || t === 'mine' || t === 'insights' ? t : 'explore';
  const w = params.get('where') ?? 'world';
  const year = params.get('year');
  const country = params.get('country');
  const trade = isTradeRegion(params.get('trade')) ? params.get('trade') : null;
  return {
    ...fallback,
    tab,
    lens,
    where: PLACE.test(w) ? w : 'world',
    browse: queryFromParams(params),
    id: params.get('id'),
    company: params.get('company'),
    about: t === 'data',
    focus: params.get('focus'),
    country,
    trade,
    prices: lens === 'energy' && !country && !trade && params.get('prices') === '1',
    year: year ? Number(year) : null,
    stats: /^[a-z]+$/.test(params.get('stats') ?? '') ? params.get('stats') : null,
    report: /^([A-Z]{2}|b:[a-z0-9-]+)$/.test(params.get('report') ?? '') ? params.get('report') : null,
    of: tab === 'insights' && /^[A-Z]{3}$/.test(params.get('of') ?? '') ? params.get('of') : null,
    full: params.get('full') === '1',
  };
}

/**
 * Writes the panel's URL into the browser's history without ever failing the app. Safari and Firefox throw a
 * SecurityError after about 100 history calls in 10 s – dragging the timeline replaced the URL once per year, and the
 * error, thrown in a React effect, unmounted the whole app (a blank screen). A run of replaces is therefore written
 * once at its start and once when it has settled (`interval` ms without a new one); a push is written at once, after
 * any replace still waiting; and a call the browser refuses is ignored – the URL catches up with the next write.
 * `freshen(url)` brings a URL up to date as it is written (the map keeps its camera in the hash meanwhile).
 */
export function createUrlWriter(h: Pick<History, 'pushState' | 'replaceState'>, { interval = 300, now = () => Date.now(), setTimeout: setT = globalThis.setTimeout, clearTimeout: clearT = (t) => globalThis.clearTimeout(t as number), freshen = (url) => url }: { interval?: number; freshen?: (url: string | URL) => string | URL; now?: () => number; setTimeout?: (fn: () => void, ms: number) => unknown; clearTimeout?: (t: unknown) => void } = {}): UrlWriter {
  let last = -Infinity;
  let pending: { state: unknown; url: string | URL } | null = null;
  let timer: unknown = null;
  const write = (kind: 'push' | 'replace', state: unknown, url: string | URL) => {
    try {
      if (kind === 'push') h.pushState(state, '', freshen(url));
      else h.replaceState(state, '', freshen(url));
    } catch {
      /* refused (too many calls): the next write brings the URL up to date */
    }
    last = now();
  };
  const cancel = () => {
    if (timer) clearT(timer);
    timer = null;
    pending = null;
  };
  const flush = () => {
    const p = pending;
    cancel();
    if (p) write('replace', p.state, p.url);
  };
  return {
    replace(state, url) {
      if (!pending && now() - last >= interval) return write('replace', state, url);
      pending = { state, url };
      if (timer) clearT(timer);
      timer = setT(flush, interval);
    },
    push(state, url) {
      flush();
      write('push', state, url);
    },
    /** drop a replace still waiting – the browser has moved to another entry (back / forward) */
    cancel,
    flush,
  };
}
