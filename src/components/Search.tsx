import { niceName } from '../../shared/names.ts';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { REGIONS } from '../config/regions';
import { countryName } from '../lib/countryNames';
import { norm, type SearchEntry } from '../lib/search';
import { byScore, matchEntry, matchRank, mergeNearby, priceHistoryMatch, pricesMatch } from '../lib/searchCore.ts';
import { SITE_SOURCE } from '../../shared/siteEmissionsCore.ts';
import type { BaseProps } from '../types';

/** What a search result leads to. */
export type SearchPick =
  | { type: 'feature'; entry: SearchEntry }
  | { type: 'company'; entry: SearchEntry }
  | { type: 'country'; code: string; name: string }
  | { type: 'region'; id: string }
  | { type: 'prices'; history?: boolean }
  | { type: 'well'; id: string };

const ORDER: Record<string, number> = { country: 0, region: 1, company: 2, field: 3, prices: 3.5, facility: 4, discovery: 5, pipeline: 6, licence: 7, storage: 7, flare: 8, emission: 8, wellbore: 9 };
const LABEL: Record<string, string> = {
  country: 'Country',
  region: 'Data region',
  prices: 'Prices',
  company: 'Company',
  field: 'Field',
  facility: 'Facility',
  discovery: 'Discovery',
  pipeline: 'Pipeline',
  licence: 'Licence',
  wellbore: 'Wellbore',
  flare: 'Gas flaring',
  emission: 'Emissions',
  storage: 'CO₂ storage',
};

export interface Result {
  key: string;
  kind: string;
  name: string;
  sub: string;
  score: number;
  pick: SearchPick;
}

interface Props {
  /** the global search index (lib/search.ts) – whatever part has loaded */
  entries: SearchEntry[];
  /** the second part (platforms, pipelines, flares) is still loading */
  loadingMore: boolean;
  /** wellbores in the loaded lookups (only while the Wellbores layer is on) */
  wells: BaseProps[];
  /** ISO3 → name of the countries in the energy data */
  countries: { code: string; name: string }[];
  /** layer sources switched off – their features are not offered */
  hiddenSources?: string[];
  /** country filter (ISO2) from Layers → Filters */
  countryFilter?: string[];
  onPick: (pick: SearchPick) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** button inside the box, left of the input (menu) */
  leading?: React.ReactNode;
  placeholder?: string;
  /** places to go to from an empty box (the largest basins): the basin becomes the place, framed on the map */
  jumps?: { id: string; name: string; bbox: [number, number, number, number] }[];
  onJump?: (jump: { id: string; name: string; bbox: [number, number, number, number] }) => void;
}

const centre = (r: Result) => {
  if (r.pick.type !== 'feature') return null;
  const [w, south, e, n] = r.pick.entry.bbox;
  return [(w + e) / 2, (south + n) / 2];
};

/** The last places picked from the search, kept on this device (shown when the box is empty). */
const RECENT_KEY = 'crude-atlas.recent-searches';
const RECENT_MAX = 6;
function loadRecent(): Result[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((r) => r && typeof r.key === 'string' && r.pick).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
/** Ideas for an empty box: one of each kind of thing the search finds */
const SUGGESTIONS = ['Johan Sverdrup', 'Ghawar', 'Permian', 'Equinor', 'Saudi Aramco', 'Norway', 'Brazil'];

/** The search box at the top of the map: features, companies, countries and data regions of the whole world. */
export default function Search({ entries, loadingMore, wells, countries, hiddenSources = [], countryFilter = [], onPick, onFocus, onBlur, leading, placeholder = 'Search fields, platforms, companies, countries…', jumps = [], onJump }: Props) {
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<Result[]>(loadRecent);
  const input = useRef<HTMLInputElement>(null);

  const blurTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(blurTimer.current), []);

  const find = (query: string): Result[] => {
    const s = norm(query.trim());
    if (!s) return [];
    const out: Result[] = [];
    const rank = (key: string) => matchRank(key, s);
    for (const c of countries) {
      const r = rank(norm(c.name));
      if (r >= 0) out.push({ key: `country-${c.code}`, kind: 'country', name: c.name, sub: 'Production, consumption & trade', score: r + ORDER.country, pick: { type: 'country', code: c.code, name: c.name } });
    }
    for (const reg of REGIONS) {
      if (!reg.available) continue;
      const r = rank(norm(reg.name));
      if (r >= 0) out.push({ key: `region-${reg.id}`, kind: 'region', name: reg.name, sub: reg.sourceShort ?? reg.source ?? '', score: r + ORDER.region, pick: { type: 'region', id: reg.id } });
    }
    const asked = pricesMatch(s);
    if (asked >= 0) out.push({ key: 'prices', kind: 'prices', name: 'Oil and gas prices', sub: 'Brent, WTI and gas in three markets', score: asked + ORDER.prices, pick: { type: 'prices' } });
    const past = priceHistoryMatch(s);
    if (past >= 0) out.push({ key: 'price-history', kind: 'prices', name: 'Oil and gas prices through history', sub: 'At the time and with inflation taken out', score: past + ORDER.prices, pick: { type: 'prices', history: true } });
    const hidden = new Set(hiddenSources);
    const countrySet = new Set(countryFilter);
    for (const e of entries) {
      const r = matchEntry(e.key, e.also, s);
      if (r < 0) continue;
      // CO₂ of a site is found under its field, platform or plant
      if (e.src && (hidden.has(e.src) || e.src === SITE_SOURCE)) continue;
      if (countrySet.size && e.kind !== 'company' && e.country && !countrySet.has(e.country)) continue;
      const inactive = /shut down|inactive|removed|decommission|abandon/i.test(e.sub);
      out.push({
        key: e.id,
        kind: e.kind,
        name: niceName(e.name),
        sub: [e.sub, e.kind !== 'company' && e.country ? countryName(e.country) : ''].filter(Boolean).join(' · '),
        // within a rank: kind, then the bigger producer / processing plant first
        score: r + (ORDER[e.kind] ?? 9) + (inactive ? 4 : 0) - Math.min(0.99, Math.log10(1 + Math.max(0, e.weight)) / 3),
        pick: e.kind === 'company' ? { type: 'company', entry: e } : { type: 'feature', entry: e },
      });
    }
    for (const w of wells) {
      const r = rank(norm(String(w.name ?? '')));
      if (r >= 0) out.push({ key: w.id, kind: 'wellbore', name: String(w.name), sub: String(w.purpose ?? w.status ?? '').toLowerCase(), score: r + ORDER.wellbore, pick: { type: 'well', id: w.id } });
    }
    return mergeNearby(out.sort(byScore), centre).slice(0, 14);
  };
  // the letters appear at once; the list follows when it is ready
  const listed = useDeferredValue(q);
  const results = useMemo(() => find(listed), [listed, entries, wells, countries, hiddenSources.join(','), countryFilter.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (r: Result) => {
    onPick(r.pick);
    const next = [r, ...recent.filter((x) => x.key !== r.key)].slice(0, RECENT_MAX);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* private mode: no memory, no harm */
    }
    setQ('');
    setActive(0);
    // close the on-screen keyboard so the map is visible again
    input.current?.blur();
  };

  const typing = q.trim().length > 0;
  // an empty box lists the recent picks (or ideas to try) instead of nothing
  const shown = typing ? results : recent;
  const open = focus;
  return (
    <div className={`search${open ? ' open' : ''}`}>
      <div className="search-box">
        {leading}
        <svg className="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
        </svg>
        <input
          ref={input}
          type="search"
          placeholder={placeholder}
          aria-label="Search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          enterKeyHint="search"
          onFocus={() => { window.clearTimeout(blurTimer.current); setFocus(true); onFocus?.(); }}
          onBlur={() => { blurTimer.current = window.setTimeout(() => { setFocus(false); onBlur?.(); }, 150); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { setActive((a) => Math.min(shown.length - 1, a + 1)); e.preventDefault(); }
            else if (e.key === 'ArrowUp') { setActive((a) => Math.max(0, a - 1)); e.preventDefault(); }
            else if (e.key === 'Enter') {
              // the list can be a letter behind: take what the box says now
              const r = (typing && listed !== q ? find(q) : shown)[active];
              if (r) choose(r);
            }
            else if (e.key === 'Escape') { setQ(''); input.current?.blur(); }
          }}
        />
        {q && (
          <button className="search-clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear search">✕</button>
        )}
      </div>
      {open && (
        <ul className="search-results" role="listbox">
          {!typing && onJump && jumps.length > 0 && (
            <li className="search-jumps" role="presentation">
              <span className="muted small">Jump to</span>
              <span className="search-jump-chips">
                {jumps.map((j) => (
                  <button key={j.id} className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => { onJump(j); input.current?.blur(); }}>{j.name}</button>
                ))}
              </span>
            </li>
          )}
          {!typing && recent.length > 0 && (
            <li className="search-head muted small">
              Recent
              <button className="link-btn small" onMouseDown={(e) => e.preventDefault()} onClick={() => { setRecent([]); localStorage.removeItem(RECENT_KEY); }}>Clear</button>
            </li>
          )}
          {shown.map((r, i) => (
            <li key={r.key} role="option" aria-selected={i === active} className={i === active ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(r)} onMouseMove={() => { if (i !== active) setActive(i); }}>
              <span className={`search-kind kind-${r.kind}`}>{LABEL[r.kind] ?? r.kind}</span>
              <span className="search-text">
                <b>{r.name}</b>
                {r.sub && <span className="muted small">{r.sub}</span>}
              </span>
            </li>
          ))}
          {!typing && (
            <li className="search-ideas" onMouseDown={(e) => e.preventDefault()}>
              <span className="muted small">Try</span>
              {SUGGESTIONS.map((t) => (
                <button key={t} className="search-idea" onClick={() => { setQ(t); setActive(0); input.current?.focus(); }}>{t}</button>
              ))}
            </li>
          )}
          {typing && !results.length && listed === q && <li className="search-empty muted small">{entries.length ? 'Nothing found' : 'Loading the search index…'}</li>}
          {typing && loadingMore && entries.length > 0 && <li className="search-empty muted small">Loading platforms and pipelines…</li>}
        </ul>
      )}
    </div>
  );
}
