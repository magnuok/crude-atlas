import { useEffect, useMemo, useRef, useState } from 'react';
import StackedAreas from './StackedAreas';
import { EmissionsTab } from './CountryEmissions';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { fmt, msm3ToKboed, pct } from '../lib/format';
import type { BrowseRow } from '../../shared/browseCore.ts';
import { countryReport, historyOf, peakYear, reportLead, type HistoryRow } from '../lib/reportCore.ts';
import { coverageText, fieldPeriod, gasText, oeRow, oeText as kboe, oilText, type OfficialProduction } from '../../shared/placeCore.ts';
import type { CountryEmissions, CountryEmissionsFile, HistorySeries } from '../types';
import ListHead from './ListHead';
import RowButton from './RowButton';
import Tile from './Tile';

export type ReportTab = 'overview' | 'fields' | 'records' | 'emissions';
const TABS: { id: ReportTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'fields', label: 'Fields & companies' },
  { id: 'records', label: 'Records' },
  { id: 'emissions', label: 'Emissions' }, // countries only
];

interface Props {
  /** a country (with its production history) or a basin (with the countries in it) */
  kind: 'country' | 'basin';
  name: string;
  /** what the field numbers rest on ("Reported data: Sodir") */
  basis: string;
  /** …and what kind of figures they are (placeCore dataBasis) */
  basisKind: Parameters<typeof fieldPeriod>[0];
  /** the country's fields and discoveries (browse index); null while loading, 'missing' with old data */
  fields: BrowseRow[] | null | 'missing';
  discoveries: BrowseRow[];
  /** the country's production history; undefined while loading, null when the file has none (always for a basin) */
  history: HistorySeries | null | undefined;
  historySource: string;
  /** the country's official production (EIA); null for a basin or a country EIA has no volumes for */
  official: OfficialProduction | null;
  /** the country's emissions from oil and gas; the file is null while loading, 'missing' when not published yet */
  emissions: CountryEmissionsFile | null | 'missing';
  emissionsOf: CountryEmissions | null;
  initialTab?: ReportTab;
  /** a basin: the countries in it whose field numbers are far from official figures */
  check?: string;
  basinName: (id: string) => string;
  countryName: (code: string) => string;
  onPickField: (row: BrowseRow) => void;
  onShowOnMap: () => void;
  onClose: () => void;
  /** the Save button */
  star?: React.ReactNode;
}

const twh = (v: number) => `${fmt(v, v < 10 ? 1 : 0)} TWh`;
const colorOf = (hc: unknown) => HC_COLORS[String(hc).toUpperCase()] ?? HC_FALLBACK;

/** A country's or basin's oil and gas on one page over the map: the lead, its fields and operators, its history and records. */
export default function PlaceReport({ kind, name, basis, basisKind, fields, discoveries, history, historySource, official, emissions, emissionsOf, initialTab = 'overview', check = '', basinName, countryName, onPickField, onShowOnMap, onClose, star }: Props) {
  const basin = kind === 'basin';
  const [tab, setTab] = useState<ReportTab>(basin ? 'overview' : initialTab);
  // on a phone the tabs are wider than the screen
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabs.current, on = nav?.querySelector<HTMLElement>('.on');
    if (nav && on) nav.scrollLeft = on.offsetLeft + on.offsetWidth - nav.offsetLeft - nav.clientWidth;
  }, [tab]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const rows = useMemo(() => (Array.isArray(fields) ? fields : []), [fields]);
  const report = useMemo(() => countryReport(rows, discoveries, { year: new Date().getFullYear() }), [rows, discoveries]);
  const years = useMemo(() => historyOf(history), [history]);
  const peak = peakYear(years);
  const kboed = msm3ToKboed(report.total, 365);
  const loading = fields === null;

  const fieldList = (n: number) => {
    const list = report.fields.slice(0, n);
    return (
      <ol className="list bars report-rank">
        {list.map((f) => (
          <li key={f.id} onClick={() => onPickField(f)}>
            <RowButton className="rank-name"><i style={{ background: colorOf(f.hc) }} /><span className="rank-text">{f.name}</span></RowButton>
            <span className="rank-bar"><span style={{ width: `${(f.oe12 / report.fields[0].oe12) * 100}%`, background: colorOf(f.hc) }} /></span>
            <span className="rank-v">{oeRow(msm3ToKboed(f.oe12, 365))} <span className="muted">· {pct(f.share)}</span></span>
            {n > 8 && <span className="rank-sub across muted small">{[basin ? countryName(f.country) : f.basin ? basinName(f.basin) : '', f.op].filter(Boolean).join(' · ')}</span>}
          </li>
        ))}
      </ol>
    );
  };
  const shareList = (items: { key: string; label: string; v: number; share: number; fields: number }[]) => (
    <ol className="list bars static report-rank">
      {items.map((o) => (
        <li key={o.key}>
          <span className="rank-name"><span className="rank-text">{o.label}</span></span>
          <span className="rank-bar"><span style={{ width: `${(o.v / items[0].v) * 100}%`, background: 'var(--accent)' }} /></span>
          <span className="rank-v">{pct(o.share)} <span className="muted">· {o.fields} field{o.fields === 1 ? '' : 's'}</span></span>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="report-page" role="dialog" aria-label={`${basin ? 'Basin' : 'Country'} report: ${name}`}>
      <div className="report-inner">
        <header className="report-head">
          <div className="report-kicker">{basin ? 'Basin report' : 'Country report'}</div>
          <div className="report-title-row">
            <h1>{name}</h1>
            <span className="report-actions">
              {star}
              <button className="btn" onClick={onShowOnMap}>Show on map</button>
              <button className="panel-close report-x" onClick={onClose} aria-label="Close the report" title="Close (Esc)">✕</button>
            </span>
          </div>
          {basis && <div className="small muted">{basis}</div>}
          <nav ref={tabs} className="report-tabs" role="tablist">
            {TABS.filter((t) => !basin || t.id !== 'emissions').map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </nav>
        </header>

        {tab === 'emissions' ? (
          <EmissionsTab name={name} file={emissions} country={emissionsOf} />
        ) : fields === 'missing' ? (
          <p className="muted">The numbers for a country arrive with the next data update.</p>
        ) : loading ? (
          <p className="muted">Loading…</p>
        ) : tab === 'overview' ? (
          <>
            <p className="report-lead">{reportLead(name, report, kboed, official)}</p>
            <div className="tiles">
              {official ? (
                <>
                  {official.oilKbd != null && <Tile big text={oilText(official.oilKbd)} label="oil and other liquids" note={official.oilShare != null && `${pct(official.oilShare)} of world`} />}
                  {official.gasBcm != null && <Tile text={gasText(official.gasBcm)} label="dry gas" note={official.gasShare != null && `${pct(official.gasShare)} of world`} />}
                </>
              ) : (
                <Tile big text={report.producing ? kboe(kboed) : '–'} label="from the fields here" note={fieldPeriod(basisKind).note} />
              )}
              <Tile text={fmt(report.producing, 0)} label="producing fields" />
              {basin ? (
                <Tile text={fmt(report.countries.length, 0)} label={report.countries.length === 1 ? 'country' : 'countries'} note={report.countries[0] && `largest: ${countryName(report.countries[0].code)}`} />
              ) : (
                <Tile text={peak ? String(peak.year) : '–'} label="peak year" note={peak && `${twh(peak.twh)} of oil & gas`} />
              )}
            </div>
            {official && report.producing > 0 && (
              <p className="small muted">
                Official production (EIA): oil {official.oilPeriod ?? '–'}, gas {official.gasPeriod ?? '–'}. The fields in the data add up to {kboe(kboed)}{coverageText(kboed, official)}.
              </p>
            )}
            {check && <p className="small muted">{check}</p>}
            {basin ? (
              report.countries.length > 1 && (
                <section className="report-section">
                  <h2>Countries <span className="muted small">(share of the basin's production in the data)</span></h2>
                  {shareList(report.countries.map((c) => ({ key: c.code, label: countryName(c.code), ...c })))}
                </section>
              )
            ) : (
              <section className="report-section">
                <h2>Production since {years[0]?.year ?? '–'}</h2>
                {history === undefined ? <p className="muted small">Loading…</p> : years.length ? <HistoryChart rows={years} /> : <p className="muted small">No production history for {name}.</p>}
                {years.length > 0 && <p className="small muted">Oil and gas production a year, by energy content (TWh), national totals.</p>}
              </section>
            )}
            {report.fields.length > 0 && (
              <section className="report-section">
                <ListHead as="h2" title="Largest fields" note="share of production in the data" action={report.fields.length > 8 ? 'More fields ›' : undefined} onAction={() => setTab('fields')} />
                {fieldList(8)}
              </section>
            )}
          </>
        ) : tab === 'fields' ? (
          <div className="report-columns">
            <section className="report-section">
              <ListHead as="h2" title="Largest fields" />
              {report.fields.length ? fieldList(15) : <p className="muted small">No producing fields in the data.</p>}
            </section>
            <div>
              {report.operators.length > 0 && (
                <section className="report-section">
                  <ListHead as="h2" title="Operators" note="share of production of the fields they operate" />
                  {shareList(report.operators.slice(0, 10).map((o) => ({ key: o.name, label: o.name, ...o })))}
                </section>
              )}
              {basin ? report.countries.length > 0 && (
                <section className="report-section">
                  <ListHead as="h2" title="Countries" />
                  {shareList(report.countries.slice(0, 10).map((c) => ({ key: c.code, label: countryName(c.code), ...c })))}
                </section>
              ) : report.basins.length > 0 && (
                <section className="report-section">
                  <ListHead as="h2" title="Basins" />
                  {shareList(report.basins.slice(0, 10).map((b) => ({ key: b.id, label: basinName(b.id), ...b })))}
                </section>
              )}
            </div>
          </div>
        ) : (
          <dl className="report-records">
            {!basin && <Record label="Peak year" value={peak ? String(peak.year) : '–'} note={peak ? `${twh(peak.twh)} of oil and gas` : undefined} />}
            <Record label="Oldest field still producing" row={report.oldest} note={report.oldest ? `on stream ${report.oldest.start}` : undefined} onPick={onPickField} />
            <Record label="Newest field in production" row={report.newest} note={report.newest ? `on stream ${report.newest.start}` : undefined} onPick={onPickField} />
            <Record label="Most recent discovery" row={report.latestDiscovery} note={report.latestDiscovery ? `found ${report.latestDiscovery.disc}` : undefined} onPick={onPickField} />
            <Record label="On stream in the last 5 years" value={`${report.recent.length} field${report.recent.length === 1 ? '' : 's'}`} note={report.recent.slice(0, 5).map((f) => `${f.name} (${f.start})`).join(', ') || undefined} />
            <Record label="Fields in the data" value={`${fmt(report.producing, 0)} producing · ${fmt(report.notProducing, 0)} not producing`} />
          </dl>
        )}
        {tab !== 'emissions' && <p className="small muted report-foot">Field numbers are the fields in the data: {fieldPeriod(basisKind).text}, in barrels of oil equivalent a day ({basis || 'reported where available, estimates elsewhere'}). {!basin && <>The history is national totals: {(historySource || 'not loaded').replace(/\.+$/, '')}.</>}</p>}
      </div>
    </div>
  );
}

function Record({ label, value, row, note, onPick }: { label: string; value?: string; row?: BrowseRow | null; note?: string; onPick?: (r: BrowseRow) => void }) {
  return (
    <div className="report-record">
      <dt>{label}</dt>
      <dd>
        {row ? <button className="link-btn" onClick={() => onPick?.(row)}>{row.name}</button> : <b>{value ?? '–'}</b>}
        {note && <span className="muted small"> · {note}</span>}
      </dd>
    </div>
  );
}

/** Oil and gas a year, stacked, in the map's two colours. */
const HistoryChart = ({ rows }: { rows: HistoryRow[] }) => (
  <StackedAreas
    rows={rows.map((r) => ({ y: r.year, oil: Math.round(r.oil * 10) / 10, gas: Math.round(r.gas * 10) / 10 }))}
    series={[{ key: 'oil', name: 'Oil', color: HC_COLORS.OIL, opacity: 0.75 }, { key: 'gas', name: 'Gas', color: HC_COLORS.GAS, opacity: 0.6 }]}
    unit="TWh a year"
    text={(v) => twh(v ?? 0)}
  />
);
