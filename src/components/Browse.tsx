import { useMemo, useState } from 'react';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { countryName, type CountryOption } from '../lib/countryNames';
import { fmt, msm3ToKboed } from '../lib/format';
import { FACILITY_TYPES, KINDS, SORTS, TOP_LISTS, listRows, rowsOf, type BrowseFile, type BrowseKind, type BrowseQuery, type BrowseRow, type FacilityType } from '../../shared/browseCore.ts';
import type { BasinsFile } from '../map/basins';
import { companiesInPlace } from '../../shared/placeCore.ts';
import type { CompaniesFile } from '../types';
import RowButton from './RowButton';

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
  /** the list; its `where` is the panel's place */
  query: BrowseQuery;
  onQuery: (q: BrowseQuery | null) => void;
  /** 'missing': data built before the browse index existed */
  index: BrowseFile | 'missing' | null;
  basins: BasinsFile | null;
  countries: CountryOption[];
  companies: CompaniesFile | null;
  onPickRow: (kind: 'field' | 'discovery' | 'facility' | 'pipeline', row: BrowseRow) => void;
  onPickCompany: (id: string) => void;
  /** a country or basin row: it becomes the panel's place */
  onPlace: (where: string) => void;
}

/** Title of a list, also the "← back" label of a feature opened from it: "Fields · Brazil". */
export function queryTitle(q: BrowseQuery, basins: BasinsFile | null): string {
  const what = q.what === 'facilities' && q.type ? TYPE_LABEL[q.type] : KIND_LABEL[q.what];
  const place = placeName(q.where, basins);
  return place && q.what !== 'countries' ? `${what} · ${place}` : what;
}

function placeName(where: string, basins: BasinsFile | null): string | null {
  if (where.startsWith('c:')) return countryName(where.slice(2));
  if (where.startsWith('b:')) return basins?.basins.find((b) => b.id === where.slice(2))?.name ?? where.slice(2);
  if (where === 'view') return 'map area';
  return null;
}

/** A list of the Oil & gas Explore (What · Sort within the panel's place); the start page is PlaceSummary. */
export default function Browse(props: BrowseProps) {
  return <BrowseList {...props} />;
}

/** Ways into the lists, on the start page: the types and ready-made top lists (all within the place). */
export function BrowseShortcuts({ onQuery }: { onQuery: (q: BrowseQuery) => void }) {
  const open = (q: Partial<BrowseQuery> & { what: BrowseKind }) => onQuery({ where: 'world', sort: SORTS[q.what][0].key, ...q });
  return (
    <>
      <h3>Lists</h3>
      <div className="browse-chips">
        <button className="quick-chip" onClick={() => open({ what: 'fields' })}>Fields</button>
        <button className="quick-chip" onClick={() => open({ what: 'discoveries' })}>Discoveries</button>
        {FACILITY_TYPES.map((t) => (
          <button key={t.id} className="quick-chip" onClick={() => open({ what: 'facilities', type: t.id })}>{t.label}</button>
        ))}
        <button className="quick-chip" onClick={() => open({ what: 'pipelines', filters: { inService: true } })}>Pipelines</button>
        <button className="quick-chip" onClick={() => open({ what: 'companies' })}>Companies</button>
        <button className="quick-chip" onClick={() => open({ what: 'basins' })}>Basins</button>
        <button className="quick-chip" onClick={() => open({ what: 'countries' })}>Countries</button>
      </div>

      <h3>Top lists</h3>
      <ul className="list whole">
        {TOP_LISTS.map((t) => (
          <li key={t.id}>
            <button onClick={() => onQuery({ ...t.q })}>{t.label} <span aria-hidden>›</span></button>
          </li>
        ))}
      </ul>
      <p className="small muted">Pick a row and the map flies there; “←” brings you back.</p>
    </>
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

function BrowseList({ query: q, onQuery, index, basins, countries, companies, onPickRow, onPickCompany, onPlace }: BrowseProps) {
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
          onClick: () => onPlace(`c:${c.code}`),
        }));
      }
      case 'basins': {
        const inPlace = q.where === 'world' ? null : new Set(placeFields.map((f) => f.basin));
        const list = (basins?.basins ?? []).filter((b) => (q.where.startsWith('c:') ? b.countries.includes(q.where.slice(2)) : !inPlace || inPlace.has(b.id)));
        if (q.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
        else list.sort((a, b) => b.kboed - a.kboed);
        const max = Math.max(...list.map((b) => b.kboed), 1);
        return list.map((b) => ({
          id: b.id, name: b.name, sub: `${fmt(b.fields, 0)} fields · ${b.countries.map(countryName).join(', ')}`, value: kboe(b.kboed), bar: b.kboed / max,
          onClick: () => onPlace(`b:${b.id}`),
        }));
      }
      case 'companies': {
        if (!companies) return [];
        const list = companiesInPlace(companies.companies, q.where === 'world' ? null : placeFields).filter((x) => x.equity > 0 || x.operated > 0);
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
  const filters = q.filters ?? {};
  const flip = (k: 'producing' | 'inService') => set({ filters: { ...filters, [k]: !filters[k] } });
  const hc = (v: 'oil' | 'gas') => set({ filters: { ...filters, hc: filters.hc === v ? undefined : v } });
  const waiting = needsIndex(q) && !file;

  return (
    <div className="panel-body browse-list">
      <button className="back" onClick={() => onQuery(null)}>← Explore</button>
      <div className="browse-controls">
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
      <h2 className="browse-title">{queryTitle(q, basins)} <span className="muted small">{waiting ? '' : `${fmt(rows.length, 0)}`}</span></h2>
      {waiting ? (
        index === 'missing' ? <p className="muted">This list arrives with the next data update.</p> : <p className="muted">Loading…</p>
      ) : q.what === 'companies' && !companies ? (
        <p className="muted">Loading companies…</p>
      ) : rows.length === 0 ? (
        <p className="muted">No {queryTitle(q, basins).toLowerCase()} in the data.</p>
      ) : (
        <>
          <ol className="list bars">
            {rows.slice(0, shown).map((r) => (
              <li key={r.id} onClick={r.onClick}>
                <RowButton className="rank-name">
                  {r.dot && <i style={{ background: r.dot }} />}
                  <span className="rank-two"><span className="rank-text">{r.name}</span>{r.sub && <span className="rank-sub muted small">{r.sub}</span>}</span>
                </RowButton>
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
