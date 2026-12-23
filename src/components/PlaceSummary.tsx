import type { ReactNode } from 'react';
import { useIsMobile } from '../lib/useMobile';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { fmt, msm3ToKboed } from '../lib/format';
import type { BrowseQuery, BrowseRow } from '../../shared/browseCore.ts';
import { coverageText, gasText, oeText as kboe, officialProduction, oilText, type Place } from '../../shared/placeCore.ts';
import type { CountryEnergy } from '../types';
import { BrowseShortcuts } from './Browse';
import { FullIcon } from './FullButton';
import RowButton from './RowButton';

interface Props {
  place: Place;
  /** the fields of the place (browse index); null while loading, 'missing' with data from before the index */
  fields: BrowseRow[] | null | 'missing';
  /** production of the world (Msm³ o.e., last 12 months) – for "% of the world" */
  worldTotal: number;
  /** official statistics (EIA) of the place – the world or a country – and of the world; null elsewhere */
  energy: { place: CountryEnergy | null; world: CountryEnergy | null; source: string } | null;
  /** how the field numbers compare with official national figures, where they are far off (placeCore deviationText) */
  check?: string;
  /** the place's own statistics (a country or basin with its authority's data): opens Overview */
  official: { label: string; onOpen: () => void } | null;
  /** a country or basin: open its report */
  onReport?: () => void;
  onPickField: (row: BrowseRow) => void;
  onAllFields: () => void;
  onAllCompanies: () => void;
  onQuery: (q: BrowseQuery) => void;
  nearMe?: ReactNode;
  /** a note above everything (the map limited to some countries) */
  banner?: ReactNode;
}

const pct = (s: number) => `${fmt(s * 100, s < 0.01 ? 1 : 0)} %`;

/** What the figures rest on. On phones behind a line to tap: it filled the half-open sheet before the first list. */
function FiguresNote({ children }: { children: ReactNode }) {
  if (!useIsMobile()) return <p className="small muted">{children}</p>;
  return (
    <details className="figures-note small muted">
      <summary>About these figures</summary>
      <p>{children}</p>
    </details>
  );
}

/** Explore's start page: the chosen place in numbers, its largest fields and operators, and ways into the lists. */
export default function PlaceSummary({ place, fields, worldTotal, energy, check, official, onReport, onPickField, onAllFields, onAllCompanies, onQuery, nearMe, banner }: Props) {
  const world = place.where === 'world';
  const rows = Array.isArray(fields) ? fields : [];
  const producing = rows.filter((f) => Number(f.oe12) > 0);
  const total = producing.reduce((s, f) => s + Number(f.oe12), 0);
  const top = [...producing].sort((a, b) => b.oe12 - a.oe12).slice(0, 5);
  const ops = new Map<string, number>();
  for (const f of producing) if (f.op) ops.set(f.op, (ops.get(f.op) ?? 0) + Number(f.oe12));
  const topOps = [...ops].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const countries = new Set(producing.map((f) => f.country).filter(Boolean)).size;
  const share = worldTotal > 0 ? total / worldTotal : 0;
  const stats = energy ? officialProduction(energy.place, energy.world) : null;
  const totalKboed = msm3ToKboed(total, 365);

  return (
    <div className="panel-body place-summary">
      {banner}
      {fields === 'missing' ? (
        <p className="muted small">The numbers for a place arrive with the next data update.</p>
      ) : !fields ? (
        <p className="muted small">Loading…</p>
      ) : stats ? (
        <>
          <div className="place-figures">
            {stats.oilKbd != null && <div><b>{oilText(stats.oilKbd)}</b><span>oil{stats.oilShare != null && ` · ${pct(stats.oilShare)} of world`}</span></div>}
            {stats.gasBcm != null && <div><b>{gasText(stats.gasBcm)}</b><span>gas{stats.gasShare != null && ` · ${pct(stats.gasShare)} of world`}</span></div>}
            <div><b>{fmt(producing.length, 0)}</b><span>producing fields</span></div>
          </div>
          <FiguresNote>
            Official production ({energy!.source}): oil and other liquids, {stats.oilPeriod ?? '–'}; dry gas, {stats.gasPeriod ?? '–'}.{' '}
            {producing.length > 0 && <>The fields in the data{world && ` (${fmt(countries, 0)} countries)`} produce {kboe(totalKboed)} of oil and gas{coverageText(totalKboed, stats)}.</>}
            {check && ` ${check}`}
          </FiguresNote>
        </>
      ) : producing.length === 0 ? (
        <p className="muted">No producing fields here in the data.</p>
      ) : (
        <>
          <div className="place-figures">
            <div><b>{kboe(msm3ToKboed(total, 365))}</b><span>from the fields here</span></div>
            {!world && <div><b>{fmt(share * 100, share < 0.01 ? 1 : 0)} %</b><span>of the world</span></div>}
            <div><b>{fmt(producing.length, 0)}</b><span>producing fields</span></div>
            {!place.where.startsWith('c:') && <div><b>{fmt(countries, 0)}</b><span>{countries === 1 ? 'country' : 'countries'}</span></div>}
          </div>
          <FiguresNote>Sum of the fields in the data: last 12 months of production, in barrels of oil equivalent a day. No official total exists for {place.where === 'view' ? 'a map area' : 'a basin'}.{check && ` ${check}`}</FiguresNote>
        </>
      )}
      {onReport && (
        <button className="official-link report-link" onClick={onReport}>
          <span><FullIcon /> {place.where.startsWith('b:') ? 'Full basin report: fields, companies, countries' : 'Full country report: history, fields, records'}</span> <span aria-hidden>›</span>
        </button>
      )}
      {nearMe}

      {top.length > 0 && (
        <>
          <h3>Largest fields</h3>
          <ol className="rank summary-rank">
            {top.map((f) => (
              <li key={f.id} onClick={() => onPickField(f)}>
                <RowButton className="rank-name"><i style={{ background: HC_COLORS[String(f.hc).toUpperCase()] ?? HC_FALLBACK }} />{f.name}</RowButton>
                <span className="rank-bar"><span style={{ width: `${(f.oe12 / top[0].oe12) * 100}%`, background: HC_COLORS[String(f.hc).toUpperCase()] ?? HC_FALLBACK }} /></span>
                <span className="rank-v">{kboe(msm3ToKboed(f.oe12, 365))}</span>
              </li>
            ))}
          </ol>
          <button className="link-btn small more-link" onClick={onAllFields}>All fields ›</button>
        </>
      )}

      {topOps.length > 1 && (
        <>
          <h3>Largest operators <span className="muted small">(gross production of the fields they operate)</span></h3>
          <ol className="rank static summary-rank">
            {topOps.map(([name, v]) => (
              <li key={name}>
                <span className="rank-name">{name}</span>
                <span className="rank-bar"><span style={{ width: `${(v / topOps[0][1]) * 100}%`, background: 'var(--accent)' }} /></span>
                <span className="rank-v">{kboe(msm3ToKboed(v, 365))}</span>
              </li>
            ))}
          </ol>
          <button className="link-btn small more-link" onClick={onAllCompanies}>All companies ›</button>
        </>
      )}

      {official && (
        <button className="official-link" onClick={official.onOpen}>
          {official.label} <span aria-hidden>›</span>
        </button>
      )}

      <BrowseShortcuts onQuery={onQuery} />
    </div>
  );
}
