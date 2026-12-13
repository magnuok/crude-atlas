/**
 * The panel's state in the URL, and which changes are a new page (pushed to the browser's history, so the
 * system's back goes back to it) or the same page changed (replaced). Plain JS; types in navCore.d.mts.
 */
import { queryFromParams, queryToParams } from './browseCore.mjs';
import { normalizeLens } from './lensCore.mjs';

const PLACE = /^(world|view|c:[A-Z]{2}|b:[a-z0-9-]+)$/;
const listOpen = (s) => !!s.browse && s.tab === 'explore' && s.lens === 'oilgas';

/** What makes a page: tab, lens, the open list (or the start page, or the official statistics), the Energy & trade country, the feature, the company, About data. */
export function pageKey(s) {
  const list = listOpen(s) ? `${s.browse.what}:${s.browse.type ?? ''}` : s.stats && s.tab === 'explore' ? `stats:${s.stats}` : 'start';
  const country = s.lens === 'energy' && s.country ? s.country : '';
  return [s.tab, s.lens, list, country, s.id ?? '', s.company ?? '', s.about ? 'about' : ''].join('|');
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
  const tab = params.get('company') || t === 'companies' ? 'companies' : t === 'nearby' || t === 'more' ? t : 'explore';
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
  };
}
