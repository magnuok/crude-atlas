import type { ReactNode } from 'react';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { fmt, msm3ToKboed } from '../lib/format';
import type { BrowseQuery, BrowseRow } from '../../shared/browseCore.ts';
import { coverageText, gasText, oeText as kboe, oeTexts, officialProduction, oilText, type Place } from '../../shared/placeCore.ts';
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
  /** what the figures rest on: under them, or on phones (where it filled the half-open sheet) above them once the ⓘ is tapped */
  note: 'below' | 'top' | 'closed';
  onAboutData: () => void;
  onPickField: (row: BrowseRow) => void;
  onAllFields: () => void;
  onAllCompanies: () => void;
  onQuery: (q: BrowseQuery) => void;
  /** the offer to use the phone's location, under the lists */
  nearMe?: ReactNode;
  /** a note above everything (the map limited to some countries) */
  banner?: ReactNode;
}

const pct = (s: number) => `${fmt(s * 100, s < 0.01 ? 1 : 0)} %`;
const ofWorld = (share: number | null | undefined) => (share != null ? `${pct(share)} of world` : undefined);

/** One headline number, in the tile of a field's or company's page: the number, then its unit and what it is. */
function Tile({ text, what, note, big }: { text: string; what: string; note?: string; big?: boolean }) {
  const [value, unit] = text.split(' ');
  return (
    <div className={big ? 'tile big' : 'tile'}>
      <div className="tile-v">{value}{unit === '%' && ' %'}</div>
      <div className="tile-l">{unit && unit !== '%' && `${unit} `}{what}{note && <><br />{note}</>}</div>
    </div>
  );
}

/** A heading with the way to the whole list beside it, and the first rows in a card. */
function ListCard({ title, means, all, onAll, children }: { title: string; means?: string; all: string; onAll: () => void; children: ReactNode }) {
  return (
    <section className="list-card">
      <header><h3>{title}</h3><button className="link-btn more-link" onClick={onAll}>{all} ›</button></header>
      {means && <p className="list-means small muted">{means}</p>}
      {children}
    </section>
  );
}

/** Explore's start page: the chosen place in numbers, its largest fields and operators, and ways into the lists. */
export default function PlaceSummary({ place, fields, worldTotal, energy, check, official, onReport, note, onAboutData, onPickField, onAllFields, onAllCompanies, onQuery, nearMe, banner }: Props) {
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
  const topTexts = oeTexts(top.map((f) => msm3ToKboed(f.oe12, 365)));
  const opTexts = oeTexts(topOps.map(([, v]) => msm3ToKboed(v, 365)));
  const about = !Array.isArray(fields) ? null : stats ? (
    <>
      Official production ({energy!.source}): oil and other liquids, {stats.oilPeriod ?? '–'}; dry gas, {stats.gasPeriod ?? '–'}.{' '}
      {producing.length > 0 && <>The fields in the data{world && ` (${fmt(countries, 0)} countries)`} produce {kboe(totalKboed)} of oil and gas{coverageText(totalKboed, stats)}.</>}
      {check && ` ${check}`}
    </>
  ) : producing.length > 0 ? (
    <>Sum of the fields in the data: last 12 months of production, in barrels of oil equivalent a day. No official total exists for {place.where === 'view' ? 'a map area' : 'a basin'}.{check && ` ${check}`}</>
  ) : null;

  return (
    <div className="panel-body place-summary">
      {banner}
      {note === 'top' && (
        <div className="figures-note small">
          {about && <p>{about}</p>}
          <button className="link-btn" onClick={onAboutData}>About the data ›</button>
        </div>
      )}
      {fields === 'missing' ? (
        <p className="muted small">The numbers for a place arrive with the next data update.</p>
      ) : !fields ? (
        <p className="muted small">Loading…</p>
      ) : stats ? (
        <div className="tiles place-tiles">
          {stats.oilKbd != null && <Tile big text={oilText(stats.oilKbd)} what="oil" note={ofWorld(stats.oilShare)} />}
          {stats.gasBcm != null && <Tile text={gasText(stats.gasBcm)} what="gas" note={ofWorld(stats.gasShare)} />}
          <Tile text={fmt(producing.length, 0)} what="producing fields" />
        </div>
      ) : producing.length === 0 ? (
        <p className="muted">No producing fields here in the data.</p>
      ) : (
        <div className="tiles place-tiles">
          <Tile big text={kboe(totalKboed)} what="from the fields here" />
          {!world && <Tile text={pct(share)} what="of the world" />}
          <Tile text={fmt(producing.length, 0)} what="producing fields" />
          {!place.where.startsWith('c:') && countries > 1 && <Tile text={fmt(countries, 0)} what="countries" />}
        </div>
      )}
      {note === 'below' && about && <p className="small muted">{about}</p>}
      {onReport && (
        <button className="official-link report-link" onClick={onReport}>
          <span><FullIcon /> {place.where.startsWith('b:') ? 'Full basin report: fields, companies, countries' : 'Full country report: history, fields, records'}</span> <span aria-hidden>›</span>
        </button>
      )}

      {top.length > 0 && (
        <ListCard title="Largest fields" all="All fields" onAll={onAllFields}>
          <ol className="rank summary-rank">
            {top.map((f, i) => (
              <li key={f.id} onClick={() => onPickField(f)}>
                <RowButton className="rank-name"><i style={{ background: HC_COLORS[String(f.hc).toUpperCase()] ?? HC_FALLBACK }} /><span className="rank-text">{f.name}</span></RowButton>
                <span className="rank-bar"><span style={{ width: `${(f.oe12 / top[0].oe12) * 100}%`, background: HC_COLORS[String(f.hc).toUpperCase()] ?? HC_FALLBACK }} /></span>
                <span className="rank-v">{topTexts[i]}</span>
              </li>
            ))}
          </ol>
        </ListCard>
      )}

      {topOps.length > 1 && (
        <ListCard title="Largest operators" means="Gross production of the fields they operate" all="All companies" onAll={onAllCompanies}>
          <ol className="rank static summary-rank">
            {topOps.map(([name, v], i) => (
              <li key={name}>
                <span className="rank-name"><span className="rank-text">{name}</span></span>
                <span className="rank-bar"><span style={{ width: `${(v / topOps[0][1]) * 100}%`, background: 'var(--accent)' }} /></span>
                <span className="rank-v">{opTexts[i]}</span>
              </li>
            ))}
          </ol>
        </ListCard>
      )}

      {nearMe}
      {official && (
        <button className="official-link" onClick={official.onOpen}>
          {official.label} <span aria-hidden>›</span>
        </button>
      )}

      <BrowseShortcuts onQuery={onQuery} />
    </div>
  );
}
