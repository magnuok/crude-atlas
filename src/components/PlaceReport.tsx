import { useEffect, useMemo, useState } from 'react';
import Charts from './Charts';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { fmt, msm3ToKboed } from '../lib/format';
import type { BrowseRow } from '../../shared/browseCore.ts';
import { countryReport, historyOf, peakYear, reportLead, type HistoryRow } from '../lib/reportCore.ts';
import { coverageText, gasText, oeText as kboe, oilText, type OfficialProduction } from '../../shared/placeCore.ts';
import type { HistorySeries } from '../types';
import RowButton from './RowButton';

type ReportTab = 'overview' | 'fields' | 'records';
const TABS: { id: ReportTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'fields', label: 'Fields & companies' },
  { id: 'records', label: 'Records' },
];

interface Props {
  /** a country (with its production history) or a basin (with the countries in it) */
  kind: 'country' | 'basin';
  name: string;
  /** what the field numbers rest on ("Reported data: Sodir") */
  basis: string;
  /** the country's fields and discoveries (browse index); null while loading, 'missing' with old data */
  fields: BrowseRow[] | null | 'missing';
  discoveries: BrowseRow[];
  /** the country's production history; undefined while loading, null when the file has none (always for a basin) */
  history: HistorySeries | null | undefined;
  historySource: string;
  /** the country's official production (EIA); null for a basin or a country EIA has no volumes for */
  official: OfficialProduction | null;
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

const kboeOf = (msm3: number) => kboe(msm3ToKboed(msm3, 365));
const pct = (s: number) => (s > 0 && s < 0.001 ? '< 0.1 %' : `${fmt(s * 100, s < 0.01 ? 1 : 0)} %`);
const twh = (v: number) => `${fmt(v, v < 10 ? 1 : 0)} TWh`;
const colorOf = (hc: unknown) => HC_COLORS[String(hc).toUpperCase()] ?? HC_FALLBACK;

/** A country's or basin's oil and gas on one page over the map: the lead, its fields and operators, its history and records. */
export default function PlaceReport({ kind, name, basis, fields, discoveries, history, historySource, official, check = '', basinName, countryName, onPickField, onShowOnMap, onClose, star }: Props) {
  const basin = kind === 'basin';
  const [tab, setTab] = useState<ReportTab>('overview');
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

  const fieldList = (n: number) => (
    <ol className="rank summary-rank report-rank">
      {report.fields.slice(0, n).map((f) => (
        <li key={f.id} onClick={() => onPickField(f)}>
          <RowButton className="rank-name"><i style={{ background: colorOf(f.hc) }} />{f.name}</RowButton>
          <span className="rank-bar"><span style={{ width: `${(f.oe12 / report.fields[0].oe12) * 100}%`, background: colorOf(f.hc) }} /></span>
          <span className="rank-v">{kboeOf(f.oe12)} <span className="muted">· {pct(f.share)}</span></span>
          {n > 8 && <span className="rank-sub muted small">{[basin ? countryName(f.country) : f.basin ? basinName(f.basin) : '', f.op].filter(Boolean).join(' · ')}</span>}
        </li>
      ))}
    </ol>
  );
  const shareList = (items: { key: string; label: string; v: number; share: number; fields: number }[]) => (
    <ol className="rank static summary-rank report-rank">
      {items.map((o) => (
        <li key={o.key}>
          <span className="rank-name">{o.label}</span>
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
            {star}
            <span className="report-actions">
              <button className="btn small" onClick={onShowOnMap}>Show on map</button>
              <button className="report-x" onClick={onClose} aria-label="Close the report" title="Close (Esc)">✕</button>
            </span>
          </div>
          {basis && <div className="small muted">{basis}</div>}
          <nav className="report-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </nav>
        </header>

        {fields === 'missing' ? (
          <p className="muted">The numbers for a country arrive with the next data update.</p>
        ) : loading ? (
          <p className="muted">Loading…</p>
        ) : tab === 'overview' ? (
          <>
            <p className="report-lead">{reportLead(name, report, kboed, official)}</p>
            <div className="report-tiles">
              {official ? (
                <>
                  {official.oilKbd != null && <div><b>{oilText(official.oilKbd)}</b><span>oil and other liquids{official.oilShare != null && ` · ${pct(official.oilShare)} of the world`}</span></div>}
                  {official.gasBcm != null && <div><b>{gasText(official.gasBcm)}</b><span>dry gas{official.gasShare != null && ` · ${pct(official.gasShare)} of the world`}</span></div>}
                </>
              ) : (
                <div><b>{report.producing ? kboe(kboed) : '–'}</b><span>oil &amp; gas from the fields, last 12 months</span></div>
              )}
              <div><b>{fmt(report.producing, 0)}</b><span>producing fields</span></div>
              {basin ? (
                <div><b>{fmt(report.countries.length, 0)}</b><span>{report.countries.length === 1 ? 'country' : 'countries'}{report.countries[0] ? ` · largest ${countryName(report.countries[0].code)}` : ''}</span></div>
              ) : (
                <div><b>{peak ? peak.year : '–'}</b><span>{peak ? `peak year · ${twh(peak.twh)} of oil & gas` : 'peak year'}</span></div>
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
                <h2>Largest fields <span className="muted small">(share of the {kind}'s production in the data)</span></h2>
                {fieldList(8)}
                {report.fields.length > 8 && <button className="link-btn small more-link" onClick={() => setTab('fields')}>More fields and operators ›</button>}
              </section>
            )}
          </>
        ) : tab === 'fields' ? (
          <div className="report-columns">
            <section className="report-section">
              <h2>Largest fields</h2>
              {report.fields.length ? fieldList(15) : <p className="muted small">No producing fields in the data.</p>}
            </section>
            <div>
              {report.operators.length > 0 && (
                <section className="report-section">
                  <h2>Operators <span className="muted small">(share of production of the fields they operate)</span></h2>
                  {shareList(report.operators.slice(0, 10).map((o) => ({ key: o.name, label: o.name, ...o })))}
                </section>
              )}
              {basin ? report.countries.length > 0 && (
                <section className="report-section">
                  <h2>Countries</h2>
                  {shareList(report.countries.slice(0, 10).map((c) => ({ key: c.code, label: countryName(c.code), ...c })))}
                </section>
              ) : report.basins.length > 0 && (
                <section className="report-section">
                  <h2>Basins</h2>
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
        <p className="small muted report-foot">Field numbers are the fields in the data, last 12 months of production in barrels of oil equivalent a day ({basis || 'reported where available, estimates elsewhere'}). {!basin && <>The history is national totals: {(historySource || 'not loaded').replace(/\.+$/, '')}.</>}</p>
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

/** Oil and gas a year, stacked. The two colours are the map's; their names stand beside the chart. */
function HistoryChart({ rows }: { rows: HistoryRow[] }) {
  const data = rows.map((r) => ({ y: r.year, oil: Math.round(r.oil * 10) / 10, gas: Math.round(r.gas * 10) / 10 }));
  return (
    <div className="report-chart">
      <div className="report-legend small" aria-hidden>
        <span><i style={{ background: HC_COLORS.OIL }} />Oil</span>
        <span><i style={{ background: HC_COLORS.GAS }} />Gas</span>
        <span className="muted">TWh a year</span>
      </div>
      <Charts height={220}>
        {({ Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="y" tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={44} unit="" />
              <Tooltip
                contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                formatter={(v: number, n: string) => [`${fmt(v, v < 10 ? 1 : 0)} TWh`, n]}
              />
              <Area type="monotone" stackId="1" dataKey="oil" name="Oil" stroke="var(--panel-solid)" strokeWidth={2} fill={HC_COLORS.OIL} fillOpacity={0.75} isAnimationActive={false} />
              <Area type="monotone" stackId="1" dataKey="gas" name="Gas" stroke="var(--panel-solid)" strokeWidth={2} fill={HC_COLORS.GAS} fillOpacity={0.6} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </Charts>
    </div>
  );
}
