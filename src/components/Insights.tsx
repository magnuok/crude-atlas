import { useId } from 'react';
import { EMISSION_COLOR, HC_COLORS } from '../config/colors';
import { fmt } from '../lib/format';
import { TOPICS, insightCountries, type Insight, type InsightChart, type InsightHue, type InsightLink } from '../lib/insightsCore.ts';
import { dateText, usdExact } from '../lib/pricesCore.ts';
import type { CountriesFile } from '../types';
import ChartTable from './ChartTable';
import Charts from './Charts';

const COLORS: Record<InsightHue, string> = { oil: HC_COLORS.OIL, gas: HC_COLORS.GAS, both: 'var(--accent)', co2: EMISSION_COLOR, us: 'var(--price-us)', europe: 'var(--price-europe)' };
const HEIGHT = 130;
const TICK = { fontSize: 11, fill: 'var(--muted)' };

interface Props {
  insights: Insight[];
  /** files are still on their way: more may come */
  loading: boolean;
  countries: CountriesFile | null;
  /** ISO3 of the country it is about; null: the world */
  code: string | null;
  onCountry: (code: string | null) => void;
  onSee: (to: InsightLink) => void;
  /** an event of History */
  onEvent: (id: string) => void;
}

/** What the data says right now, for the world or a country: each takeaway with its period, a small chart and the way to its figures. */
export default function Insights({ insights, loading, countries, code, onCountry, onSee, onEvent }: Props) {
  const options = insightCountries(countries);
  const name = code ? options.find((c) => c.code === code)?.name ?? (countries ? null : code) : 'World';
  return (
    <div className="panel-body insights">
      <div className="kicker insights-kicker">Insights</div>
      <label className="place-pick" title="Change the place the takeaways are about">
        <h2 className="place-pick-name">{name ?? 'Unknown country'}</h2>
        <span className="place-pick-caret" aria-hidden>▾</span>
        <select aria-label="Place" value={name && code ? code : ''} onChange={(e) => onCountry(e.target.value || null)}>
          <option value="">World</option>
          <optgroup label="Countries">{options.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</optgroup>
        </select>
      </label>
      <p className="small muted">Key takeaways, calculated from the data in the atlas. They change when the data does.</p>
      {TOPICS.map(({ id, title }) => {
        const list = insights.filter((i) => i.topic === id);
        return list.length > 0 && (
          <section key={id}>
            <h3>{title}</h3>
            <div className="insight-cards">{list.map((i) => <Card key={i.id} insight={i} onSee={onSee} onEvent={onEvent} />)}</div>
          </section>
        );
      })}
      {loading ? <p className="muted small" role="status">Loading…</p> : !insights.length && (
        <p className="muted">{name ? `The data has too little about ${name} for a takeaway.` : 'No country in the data has this code.'}</p>
      )}
    </div>
  );
}

function Card({ insight: i, onSee, onEvent }: { insight: Insight } & Pick<Props, 'onSee' | 'onEvent'>) {
  const title = useId();
  return (
    <article className="insight" aria-labelledby={title}>
      {/* a number and its % stay on one line */}
      <h4 id={title}>{i.title.replaceAll(' %', '\u00a0%')}</h4>
      <p className="small muted">{i.period}</p>
      {i.chart.kind === 'bars' ? <Bars chart={i.chart} /> : <Lines chart={i.chart} />}
      {i.since && (
        <p className="small insight-since">These figures are from before {i.since.year}: <button className="link-btn inline" onClick={() => onEvent(i.since!.id)}>{i.since.title} ›</button></p>
      )}
      <div className="insight-links">
        <button className="link-btn small" onClick={() => onSee(i.see)}>See the data ›</button>
        {i.background && <button className="link-btn small" onClick={() => onEvent(i.background!.id)}>Background: {i.background.title} ({i.background.year}) ›</button>}
      </div>
    </article>
  );
}

function Bars({ chart }: { chart: Extract<InsightChart, { kind: 'bars' }> }) {
  const max = Math.max(...chart.rows.map((r) => r.value)) || 1;
  return (
    <figure>
      <figcaption className="small muted">{chart.caption}</figcaption>
      <ul className="insight-bars">
        {chart.rows.map((r) => (
          <li key={r.name} className={r.on ? 'on' : undefined}>
            <span className="rank-text" title={r.name}>{r.name}</span>
            <span className="rank-bar"><span style={{ width: `${(r.value / max) * 100}%`, background: COLORS[chart.hue] }} /></span>
            <span className="rank-v">{r.text}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Lines({ chart }: { chart: Extract<InsightChart, { kind: 'lines' }> }) {
  const { unit, lines, rows } = chart;
  const text = (v: number) => (unit === '$' ? usdExact(v) : `${fmt(v, v < 1 ? 2 : v < 10 ? 1 : 0)} ${unit}`);
  const byDay = chart.time === 'day';
  // months have 28 to 31 days, gas is priced by the month
  const monthly = byDay && rows.length < 20;
  // a long run of years is marked at round ones
  const first = rows[0]?.t ?? 0, last = rows.at(-1)?.t ?? 0, step = last - first > 60 ? 20 : last - first > 25 ? 10 : 0;
  const ticks = !byDay && step ? Array.from({ length: Math.floor(last / step) - Math.ceil(first / step) + 1 }, (_, i) => (Math.ceil(first / step) + i) * step) : undefined;
  const when = (t: number) => (byDay ? dateText(new Date(t).toISOString().slice(0, monthly ? 7 : 10), 0) : String(t));
  return (
    <figure>
      <figcaption className="small muted">{chart.caption}{unit !== '$' && `, ${unit}`}</figcaption>
      <div aria-hidden>
        <Charts height={HEIGHT}>
          {({ CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
            <ResponsiveContainer width="100%" height={HEIGHT}>
              <LineChart data={rows} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} scale={byDay ? 'time' : 'linear'} ticks={ticks} tick={TICK} tickLine={false} axisLine={false} minTickGap={24} allowDecimals={false}
                  tickFormatter={(t: number) => (byDay ? new Date(t).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) : String(t))} />
                <YAxis domain={[0, 'auto']} tickCount={4} tick={TICK} tickLine={false} axisLine={false} width={40} tickFormatter={(v: number) => (unit === '$' ? `$${v}` : fmt(v, 1))} />
                <Tooltip
                  contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text)' }}
                  labelFormatter={when}
                  formatter={(v: number, name: string) => [text(v), name]}
                />
                {lines.map((l) => <Line key={l.key} type="linear" dataKey={l.key} name={l.name} stroke={COLORS[l.hue]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          )}
        </Charts>
      </div>
      <ChartTable caption={chart.caption} rows={rows.map((r) => [when(r.t), lines.flatMap((l) => (r[l.key] == null ? [] : [lines.length > 1 ? `${l.name} ${text(r[l.key]!)}` : text(r[l.key]!)])).join(', ')])} />
      {lines.length > 1 && <div className="chart-legend">{lines.map((l) => <span key={l.key}><i style={{ background: COLORS[l.hue] }} />{l.name}</span>)}</div>}
    </figure>
  );
}
