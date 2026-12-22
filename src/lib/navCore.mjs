/**
 * The panel's state in the URL, and which changes are a new page (pushed to the browser's history, so the
 * system's back goes back to it) or the same page changed (replaced). Plain JS; types in navCore.d.mts.
 */
import { queryFromParams, queryToParams } from './browseCore.mjs';
import { normalizeLens } from './lensCore.mjs';

const PLACE = /^(world|view|c:[A-Z]{2}|b:[a-z0-9-]+)$/;
const listOpen = (s) => !!s.browse && s.tab === 'explore' && s.lens === 'oilgas';

/** What makes a page: tab, lens, the open list (or the start page, or the official statistics), the Energy & trade country, the feature, the company, About data, a country report, the panel as a full page. */
export function pageKey(s) {
  const list = listOpen(s) ? `${s.browse.what}:${s.browse.type ?? ''}` : s.stats && s.tab === 'explore' ? `stats:${s.stats}` : 'start';
  const country = s.lens === 'energy' && s.country ? s.country : '';
  // Saved and Near me are the two halves of Mine: switching between them is not a new page
  return [s.tab === 'nearby' ? 'mine' : s.tab, s.lens, list, country, s.id ?? '', s.company ?? '', s.about ? 'about' : '', s.report ? `report:${s.report}` : '', s.full ? 'full' : ''].join('|');
}

/** A new page → push; the same page changed (sort, filter, place, camera) → replace. A map click from one feature to the next replaces too. */
export function shouldPush(prev, next, opts = {}) {
  if (pageKey(prev) === pageKey(next)) return false;
  if (opts.fromMap && prev.id && next.id && pageKey({ ...prev, id: next.id }) === pageKey(next)) return false;
  return true;
}

/** The URL parameters of a state (keys with nothing to say are left out). */
export function paramsFromState(s) {
  const p = {};
  if (s.id) p.id = s.id;
  if (s.company) p.company = s.company;
  if (s.focus) p.focus = s.focus;
  if (s.lens === 'energy' && s.country) p.country = s.country;
  if (s.lens === 'history' && s.year != null) p.year = String(s.year);
  // History and a country carry their lens in ?year= / ?country=
  if (s.lens !== 'oilgas' && s.lens !== 'history' && !(s.lens === 'energy' && s.country)) p.lens = s.lens;
  // the list's place is the panel's place (written once, below)
  if (listOpen(s)) Object.assign(p, queryToParams({ ...s.browse, where: 'world' }));
  if (s.where && s.where !== 'world') p.where = s.where;
  if (s.stats && s.tab === 'explore' && !listOpen(s)) p.stats = s.stats;
  if (s.report) p.report = s.report;
  if (s.full) p.full = '1';
  if (s.about) p.tab = 'data';
  else if (s.tab !== 'explore') p.tab = s.tab;
  return p;
}

/** The state a URL describes; what it leaves out comes from `fallback`. */
export function stateFromParams(params, fallback) {
  const lens = params.get('lens') ? normalizeLens(params.get('lens'))
    : params.get('country') || params.get('tab') === 'countries' ? 'energy'
    : params.get('year') || params.get('tab') === 'history' ? 'history'
    : 'oilgas';
  const t = params.get('tab');
  const tab = params.get('company') || t === 'companies' ? 'companies' : t === 'nearby' || t === 'more' || t === 'mine' ? t : 'explore';
  const w = params.get('where') ?? 'world';
  const year = params.get('year');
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
    country: params.get('country'),
    year: year ? Number(year) : null,
    stats: /^[a-z]+$/.test(params.get('stats') ?? '') ? params.get('stats') : null,
    report: /^([A-Z]{2}|b:[a-z0-9-]+)$/.test(params.get('report') ?? '') ? params.get('report') : null,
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
export function createUrlWriter(h, { interval = 300, now = () => Date.now(), setTimeout: setT = globalThis.setTimeout, clearTimeout: clearT = globalThis.clearTimeout, freshen = (url) => url } = {}) {
  let last = -Infinity;
  let pending = null;
  let timer = null;
  const write = (kind, state, url) => {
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
