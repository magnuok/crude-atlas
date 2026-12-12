import { useMemo, useState, type ReactNode } from 'react';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { countryName, type CountryOption } from '../lib/countryNames';
import { fmt, msm3ToKboed } from '../lib/format';
import { FACILITY_TYPES, KINDS, SORTS, TOP_LISTS, listRows, rowsOf, type BrowseFile, type BrowseKind, type BrowseQuery, type BrowseRow, type FacilityType } from '../lib/browseCore.mjs';
import type { BasinsFile } from '../map/basins';
import type { CompaniesFile, ViewStats } from '../types';

const PAGE = 50;
/** rows shown per list, kept while a row's detail is open so "← back" returns to the same place */
const shownByList = new Map<string, number>();
const TYPE_LABEL = Object.fromEntries(FACILITY_TYPES.map((t) => [t.id, t.label])) as Record<FacilityType, string>;
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label])) as Record<BrowseKind, string>;
/** lists that need tiles/lookup/browse.json (countries and basins come from files loaded at start) */
export const needsIndex = (q: BrowseQuery) => q.what !== 'basins' && q.what !== 'countries';

/** "1.4 Mboe/d" / "85 kboe/d" */
const kboe = (v: number) => (v >= 1000 ? `${fmt(v / 1000, v >= 10000 ? 0 : 1)} Mboe/d` : `${fmt(v, v < 10 ? 1 : 0)} kboe/d`);
const yearOf = (v: unknown) => (v ? String(v) : '–');

export interface BrowseProps {
  /** null: the start page */
  query: BrowseQuery | null;
  onQuery: (q: BrowseQuery | null) => void;
  /** the "In view" statistics page (the old Explore panel) */
  onInView: () => void;
  view: ViewStats | null;
  /** 'missing': data built before the browse index existed */
  index: BrowseFile | 'missing' | null;
  basins: BasinsFile | null;
  countries: CountryOption[];
  companies: CompaniesFile | null;
  onPickRow: (kind: 'field' | 'discovery' | 'facility' | 'pipeline', row: BrowseRow) => void;
  onPickCompany: (id: string) => void;
  /** frame the place on the map (a country: its infrastructure in focus) */
  onShowPlace: (where: string) => void;
  /** the place's country in Energy & trade */
  onEnergy?: (iso2: string) => void;
  nearMe?: ReactNode;
}

/** Title of a list, also the "← back" label of a feature opened from it: "Fields in Brazil". */
export function queryTitle(q: BrowseQuery, basins: BasinsFile | null): string {
  const what = q.what === 'facilities' && q.type ? TYPE_LABEL[q.type] : KIND_LABEL[q.what];
  const place = placeName(q.where, basins);
  return place && q.what !== 'countries' ? `${what} ${q.where === 'view' ? 'in view' : `in ${place}`}` : what;
}

function placeName(where: string, basins: BasinsFile | null): string | null {
  if (where.startsWith('c:')) return countryName(where.slice(2));
  if (where.startsWith('b:')) return basins?.basins.find((b) => b.id === where.slice(2))?.name ?? where.slice(2);
  if (where === 'view') return 'view';
  return null;
}

/**
 * Explore for the Oil & gas lens: a start page of places, types and top lists, all of which open one list
 * (Where · What · Sort). The list never changes by itself – "In view" is a snapshot of the map.
 */
export default function Browse(props: BrowseProps) {
  return props.query ? <BrowseList {...props} query={props.query} /> : <StartPage {...props} />;
}

function StartPage({ onQuery, onInView, view, nearMe }: BrowseProps) {
  const open = (q: Partial<BrowseQuery> & { what: BrowseKind }) => onQuery({ where: 'world', sort: SORTS[q.what][0].key, ...q });
  const kboed = view ? msm3ToKboed(view.oe12, 365) : 0;
  const place = !view ? null : view.zoom < 2.5 ? 'The world' : view.regions.length === 1 ? null : `${view.regions.length} data regions`;
  return (
    <div className="panel-body browse-start">
      <button className="inview-line" onClick={onInView} title="Production, largest fields and operators in the part of the map you are looking at">
        <span className="kicker">In view{place ? ` · ${place}` : ''}</span>
        <span>{view ? <><b>{kboe(kboed)}</b> · {fmt(view.producing, 0)} producing fields</> : 'Loading…'}</span>
        <span className="go" aria-hidden>›</span>
      </button>
      {nearMe}

      <h3>Places</h3>
      <div className="browse-links">
        <button onClick={() => open({ what: 'countries' })}>Countries <span aria-hidden>›</span></button>
        <button onClick={() => open({ what: 'basins' })}>Basins <span aria-hidden>›</span></button>
      </div>

      <h3>Types</h3>
      <div className="browse-chips">
        <button className="quick-chip" onClick={() => open({ what: 'fields' })}>Fields</button>
        <button className="quick-chip" onClick={() => open({ what: 'discoveries' })}>Discoveries</button>
        {FACILITY_TYPES.map((t) => (
          <button key={t.id} className="quick-chip" onClick={() => open({ what: 'facilities', type: t.id })}>{t.label}</button>
        ))}
        <button className="quick-chip" onClick={() => open({ what: 'pipelines', filters: { inService: true } })}>Pipelines</button>
        <button className="quick-chip" onClick={() => open({ what: 'companies' })}>Companies</button>
      </div>

      <h3>Top lists</h3>
      <ul className="browse-top">
        {TOP_LISTS.map((t) => (
          <li key={t.id}>
            <button onClick={() => onQuery({ ...t.q })}>{t.label} <span aria-hidden>›</span></button>
          </li>
        ))}
      </ul>
      <p className="small muted">Pick a row and the map flies there; “←” brings you back to the list.</p>
    </div>
  );
}

interface Row {
  id: string;
  name: string;
  sub: string;
  value: string;
  /** bar length 0–1 */
  bar?: number;
  dot?: string;
  onClick: () => void;
}

function BrowseList({ query: q, onQuery, view, index, basins, countries, companies, onPickRow, onPickCompany, onShowPlace, onEnergy }: BrowseProps & { query: BrowseQuery }) {
  const listKey = JSON.stringify(q);
  const [shown, setShownState] = useState(() => shownByList.get(listKey) ?? PAGE);
  const setShown = (n: number) => {
    shownByList.set(listKey, n);
    setShownState(n);
  };
  const set = (patch: Partial<BrowseQuery>) => onQuery({ ...q, ...patch });
  const file = index && index !== 'missing' ? index : null;
  const fields = useMemo(() => rowsOf(file, 'fields'), [file]);
  const basinName = (id: string) => basins?.basins.find((b) => b.id === id)?.name ?? '';
  const total = countries.reduce((a, c) => a + c.oe12, 0);
  // the fields of the place: for place headers, companies' production in the place and country counts
  const placeFields = useMemo(() => listRows(fields, { what: 'fields', where: q.where, sort: 'oe12', viewBox: q.viewBox }), [fields, q.where, q.viewBox]);

  const rows: Row[] = useMemo(() => {
    const pick = (kind: 'field' | 'discovery' | 'facility' | 'pipeline', r: BrowseRow) => () => onPickRow(kind, r);
    const country = (c: string) => (c ? countryName(c) : '');
    switch (q.what) {
      case 'countries': {
        const producing = new Map<string, number>();
        for (const f of fields) if (f.oe12 > 0) producing.set(f.country, (producing.get(f.country) ?? 0) + 1);
        const list = countries.filter((c) => c.oe12 > 0).map((c) => ({ ...c, kb: msm3ToKboed(c.oe12, 365) }));
        if (q.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
        const max = Math.max(...list.map((c) => c.kb), 1);
        return list.map((c) => ({
          id: c.code, name: c.name, sub: producing.has(c.code) ? `${fmt(producing.get(c.code), 0)} producing fields` : '', value: kboe(c.kb), bar: c.kb / max,
          onClick: () => { onQuery({ what: 'fields', where: `c:${c.code}`, sort: 'oe12' }); onShowPlace(`c:${c.code}`); },
        }));
      }
      case 'basins': {
        const list = (basins?.basins ?? []).filter((b) => !q.where.startsWith('c:') || b.countries.includes(q.where.slice(2)));
        if (q.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
        else list.sort((a, b) => b.kboed - a.kboed);
        const max = Math.max(...list.map((b) => b.kboed), 1);
        return list.map((b) => ({
          id: b.id, name: b.name, sub: `${fmt(b.fields, 0)} fields · ${b.countries.map(countryName).join(', ')}`, value: kboe(b.kboed), bar: b.kboed / max,
          onClick: () => { onQuery({ what: 'fields', where: `b:${b.id}`, sort: 'oe12' }); onShowPlace(`b:${b.id}`); },
        }));
      }
      case 'companies': {
        if (!companies) return [];
        const inPlace = q.where === 'world' ? null : new Map(placeFields.map((f) => [f.id, f]));
        const list = companies.companies.map((c) => {
          if (!inPlace) return { c, equity: c.equity12, operated: c.operated12, n: c.fields.length };
          let equity = 0, operated = 0, n = 0;
          for (const f of c.fields) {
            if (!inPlace.has(f.id)) continue;
            n++;
            equity += (f.share / 100) * f.oe12;
            if (f.operator) operated += f.oe12;
          }
          return { c, equity, operated, n };
        }).filter((x) => x.n > 0 && (x.equity > 0 || x.operated > 0));
        const key = q.sort === 'operated' ? 'operated' : q.sort === 'fields' ? 'n' : 'equity';
        list.sort((a, b) => b[key] - a[key]);
        const max = Math.max(...list.map((x) => x[key]), 1e-9);
        return list.map((x) => ({
          id: x.c.id, name: x.c.short || x.c.name, sub: `${fmt(x.n, 0)} field${x.n === 1 ? '' : 's'}${x.operated > 0 ? ` · operates ${kboe(msm3ToKboed(x.operated, 365))}` : ''}`,
          value: key === 'n' ? fmt(x.n, 0) : kboe(msm3ToKboed(key === 'operated' ? x.operated : x.equity, 365)), bar: x[key] / max,
          onClick: () => onPickCompany(x.c.id),
        }));
      }
      case 'fields': {
        const list = listRows(fields, q);
        const max = Math.max(...list.slice(0, 1).map((f) => f.oe12), 1e-9);
        return list.map((f) => ({
          id: f.id, name: f.name, sub: [country(f.country), basinName(f.basin), f.op].filter(Boolean).join(' · '),
          value: q.sort === 'start' ? yearOf(f.start) : f.oe12 > 0 ? kboe(msm3ToKboed(f.oe12, 365)) : f.status || '–',
          bar: q.sort === 'oe12' ? f.oe12 / max : undefined, dot: HC_COLORS[String(f.hc).toUpperCase()] ?? HC_FALLBACK, onClick: pick('field', f),
        }));
      }
      case 'discoveries':
        return listRows(rowsOf(file, 'discoveries'), q).map((d) => ({
          id: d.id, name: d.name, sub: [country(d.country), basinName(d.basin)].filter(Boolean).join(' · '), value: yearOf(d.disc),
          dot: HC_COLORS[String(d.hc).toUpperCase()] ?? HC_FALLBACK, onClick: pick('discovery', d),
        }));
      case 'facilities': {
        const list = listRows(rowsOf(file, 'facilities'), q);
        const max = Math.max(...list.slice(0, 1).map((f) => Number(f.cap) || 0), 1e-9);
        return list.map((f) => ({
          id: f.id, name: f.name, sub: [q.type ? '' : TYPE_LABEL[f.type as FacilityType], country(f.country), f.active ? '' : 'inactive'].filter(Boolean).join(' · '),
          value: q.sort === 'start' ? yearOf(f.start) : f.cap ? kboe(Number(f.cap)) : yearOf(f.start),
          bar: q.sort === 'cap' && f.cap ? Number(f.cap) / max : undefined, onClick: pick('facility', f),
        }));
      }
      case 'pipelines': {
        const list = listRows(rowsOf(file, 'pipelines'), q);
        const max = Math.max(...list.slice(0, 1).map((p) => Number(p.km) || 0), 1e-9);
        return list.map((p) => ({
          id: p.id, name: p.name, sub: [p.medium, p.dim ? `${p.dim}″` : '', country(p.country)].filter(Boolean).join(' · '),
          value: q.sort === 'dim' ? (p.dim ? `${p.dim}″` : '–') : q.sort === 'start' ? yearOf(p.start) : p.km ? `${fmt(p.km, 0)} km` : '–',
          bar: q.sort === 'km' && p.km ? Number(p.km) / max : undefined, onClick: pick('pipeline', p),
        }));
      }
    }
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, file, fields, placeFields, countries, basins, companies]);

  const whatValue = q.what === 'facilities' && q.type ? `facilities:${q.type}` : q.what;
  const setWhat = (v: string) => {
    const [what, type] = v.split(':') as [BrowseKind, FacilityType | undefined];
    // a place stays; a sort the new kind does not have falls back to its default
    const sort = SORTS[what].some((s) => s.key === q.sort) ? q.sort : SORTS[what][0].key;
    set({ what, type, sort, filters: what === 'pipelines' || what === 'facilities' ? q.filters : what === 'fields' || what === 'discoveries' ? { hc: q.filters?.hc, producing: what === 'fields' ? q.filters?.producing : undefined } : undefined });
  };
  const setWhere = (where: string) => set({ where, viewBox: where === 'view' ? view?.bounds : undefined });
  const filters = q.filters ?? {};
  const flip = (k: 'producing' | 'inService') => set({ filters: { ...filters, [k]: !filters[k] } });
  const hc = (v: 'oil' | 'gas') => set({ filters: { ...filters, hc: filters.hc === v ? undefined : v } });
  // "In view" is a snapshot: offer to take the map's current area when it has moved
  const moved = q.where === 'view' && view && q.viewBox && view.bounds.some((v, i) => Math.abs(v - q.viewBox![i]) > 1e-3);
  const waiting = needsIndex(q) && !file;

  return (
    <div className="panel-body browse-list">
      <button className="back" onClick={() => onQuery(null)}>← Explore</button>
      <div className="browse-controls">
        <label className="chip-select">
          <span className="sr-only">Where</span>
          <select value={q.what === 'countries' ? 'world' : q.where} onChange={(e) => setWhere(e.target.value)} disabled={q.what === 'countries'}>
            <option value="world">Whole world</option>
            <option value="view">In view</option>
            <optgroup label="Countries">
              {countries.filter((c) => c.oe12 > 0).map((c) => <option key={c.code} value={`c:${c.code}`}>{c.name}</option>)}
              {q.where.startsWith('c:') && !countries.some((c) => `c:${c.code}` === q.where) && <option value={q.where}>{countryName(q.where.slice(2))}</option>}
            </optgroup>
            <optgroup label="Basins">
              {(basins?.basins ?? []).map((b) => <option key={b.id} value={`b:${b.id}`}>{b.name}</option>)}
            </optgroup>
          </select>
        </label>
        <label className="chip-select">
          <span className="sr-only">What</span>
          <select value={whatValue} onChange={(e) => setWhat(e.target.value)}>
            <option value="fields">Fields</option>
            <option value="discoveries">Discoveries</option>
            <optgroup label="Facilities">
              <option value="facilities">All facilities</option>
              {FACILITY_TYPES.map((t) => <option key={t.id} value={`facilities:${t.id}`}>{t.label}</option>)}
            </optgroup>
            <option value="pipelines">Pipelines</option>
            <option value="companies">Companies</option>
            <option value="basins">Basins</option>
            <option value="countries">Countries</option>
          </select>
        </label>
        <label className="chip-select">
          <span className="sr-only">Sort by</span>
          <select value={q.sort} onChange={(e) => set({ sort: e.target.value })}>
            {SORTS[q.what].map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      </div>
      {(q.what === 'fields' || q.what === 'discoveries' || q.what === 'facilities' || q.what === 'pipelines') && (
        <div className="browse-filters">
          {(q.what === 'fields' || q.what === 'discoveries') && (
            <>
              <button className={`quick-chip small${filters.hc === 'oil' ? ' on' : ''}`} onClick={() => hc('oil')}><i className="dot" style={{ background: '#22c55e' }} />Oil</button>
              <button className={`quick-chip small${filters.hc === 'gas' ? ' on' : ''}`} onClick={() => hc('gas')}><i className="dot" style={{ background: '#ef4444' }} />Gas</button>
            </>
          )}
          {q.what === 'fields' && <button className={`quick-chip small${filters.producing ? ' on' : ''}`} onClick={() => flip('producing')}>Producing</button>}
          {(q.what === 'facilities' || q.what === 'pipelines') && <button className={`quick-chip small${filters.inService ? ' on' : ''}`} onClick={() => flip('inService')}>In service</button>}
        </div>
      )}
      {moved && <button className="btn small update-area" onClick={() => set({ viewBox: view!.bounds })}>↻ Update to this area</button>}

      <PlaceHeader q={q} basins={basins} countries={countries} total={total} placeFields={placeFields} onShowPlace={onShowPlace} onEnergy={onEnergy} />

      <h2 className="browse-title">{queryTitle(q, basins)} <span className="muted small">{waiting ? '' : `${fmt(rows.length, 0)}`}</span></h2>
      {waiting ? (
        index === 'missing' ? <p className="muted">This list arrives with the next data update.</p> : <p className="muted">Loading…</p>
      ) : q.what === 'companies' && !companies ? (
        <p className="muted">Loading companies…</p>
      ) : rows.length === 0 ? (
        <p className="muted">No {queryTitle(q, basins).toLowerCase()} in the data.</p>
      ) : (
        <>
          <ol className="rank browse-rows">
            {rows.slice(0, shown).map((r) => (
              <li key={r.id} onClick={r.onClick}>
                <span className="rank-name">
                  {r.dot && <i style={{ background: r.dot }} />}
                  <span className="browse-name">{r.name}{r.sub && <span className="muted small browse-sub">{r.sub}</span>}</span>
                </span>
                <span className="rank-bar">{r.bar != null && <span style={{ width: `${Math.max(2, r.bar * 100)}%`, background: r.dot ?? 'var(--accent)' }} />}</span>
                <span className="rank-v">{r.value}</span>
              </li>
            ))}
          </ol>
          {rows.length > shown && <button className="btn small show-more" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more</button>}
        </>
      )}
    </div>
  );
}

/** Numbers of the place when the list is about one country or basin. */
function PlaceHeader({ q, basins, countries, total, placeFields, onShowPlace, onEnergy }: { q: BrowseQuery; basins: BasinsFile | null; countries: CountryOption[]; total: number; placeFields: BrowseRow[]; onShowPlace: (where: string) => void; onEnergy?: (iso2: string) => void }) {
  const country = q.where.startsWith('c:') ? q.where.slice(2) : null;
  const basin = q.where.startsWith('b:') ? basins?.basins.find((b) => b.id === q.where.slice(2)) : null;
  if ((!country && !basin) || q.what === 'countries') return null;
  const kb = country ? msm3ToKboed(countries.find((c) => c.code === country)?.oe12 ?? 0, 365) : basin!.kboed;
  const world = msm3ToKboed(total, 365) || basins?.totalKboed || 1;
  const producing = placeFields.filter((f) => f.oe12 > 0).length || (basin ? basin.fields : 0);
  const ops = new Map<string, number>();
  for (const f of placeFields) if (f.op && f.oe12 > 0) ops.set(f.op, (ops.get(f.op) ?? 0) + f.oe12);
  const top = [...ops].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
  return (
    <div className="place-card">
      <div className="kicker">{country ? 'Country' : 'Basin'}</div>
      <div className="place-name">{country ? countryName(country) : basin!.name}</div>
      <div className="place-stats">
        <span><b>{kboe(kb)}</b> produced</span>
        <span><b>{fmt((kb / world) * 100, kb / world < 0.01 ? 1 : 0)}%</b> of the world</span>
        {producing > 0 && <span><b>{fmt(producing, 0)}</b> producing fields</span>}
      </div>
      {top.length > 0 && <div className="small muted">Largest operators: {top.join(', ')}</div>}
      <div className="place-actions">
        <button className="btn small" onClick={() => onShowPlace(q.where)}>Show on map</button>
        {country && onEnergy && <button className="link-btn small" onClick={() => onEnergy(country)}>Energy &amp; trade ›</button>}
      </div>
    </div>
  );
}
