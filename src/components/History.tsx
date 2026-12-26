import { useMemo, useRef, type MutableRefObject } from 'react';
import ListHead from './ListHead';
import Charts from './Charts';
import { HC_COLORS } from '../config/colors';
import { EVENT_KIND_COLORS, EVENT_KIND_LABELS, HISTORY_EVENTS } from '../config/historyEvents';
import { FUEL_LABELS, fmtEnergy, rankProducers, twhToBcm, twhToMbd, worldValue } from '../lib/history';
import { figuresYear } from '../lib/timelineCore.ts';
import ByInput from './ByInput';
import type { HistoryEvent, HistoryFile, HistoryFuel, HistoryState, PricesFile } from '../types';
import Tile from './Tile';
import HistoryPrices, { PriceTile, scrollToPrices } from './HistoryPrices';

interface Props {
  data: HistoryFile | null;
  error: string | null;
  state: HistoryState;
  /** the event shown in the story card (explicitly picked, or the latest one up to the year) */
  event: HistoryEvent | null;
  onChange: (patch: Partial<HistoryState>) => void;
  onPickEvent: (id: string) => void;
  /** one price a year; null: not loaded, or not published */
  prices: PricesFile | null;
  /** opened to read the prices */
  pricesWanted: MutableRefObject<boolean>;
  /** open a field from one of the regional snapshots */
  onShowField: (id: string) => void;
}

const FUELS: HistoryFuel[] = ['total', 'oil', 'gas'];

/** Sidebar panel of the History tab: story card, world totals and the largest producers of the selected year. */
export default function History({ data, error, state, event, onChange, onPickEvent, prices, pricesWanted, onShowField }: Props) {
  const { year, fuel } = state;
  const pricesTop = useRef<HTMLDivElement>(null);
  /** the year of the production figures: the timeline can run on after the last ones */
  const figYear = figuresYear(year, data?.to ?? year);
  const ranked = useMemo(() => (data ? rankProducers(data, fuel, figYear, 10) : []), [data, fuel, figYear]);
  const chart = useMemo(
    () =>
      data
        ? // gas as oil equivalent (same energy), so both share one axis – a line of "thousand bcm" lay flat along the bottom
          data.world.oil.map((oil, i) => ({ y: data.from + i, oil: twhToMbd(oil ?? 0), gas: twhToMbd(data.world.gas[i] ?? 0), bcm: twhToBcm(data.world.gas[i] ?? 0) }))
        : [],
    [data],
  );

  if (error) return <div className="panel-body">{error}</div>;
  if (!data) return <div className="panel-body muted">Loading the history of oil and gas…</div>;

  const world = worldValue(data, fuel, figYear);
  const producers = data.countries.filter((c) => {
    const i = figYear - c.from;
    return i >= 0 && ((c.oil[i] ?? 0) > 0 || (c.gas[i] ?? 0) > 0);
  }).length;
  const eventIndex = event ? HISTORY_EVENTS.indexOf(event) : -1;
  const prev = eventIndex > 0 ? HISTORY_EVENTS[eventIndex - 1] : null;
  const next = eventIndex >= 0 && eventIndex < HISTORY_EVENTS.length - 1 ? HISTORY_EVENTS[eventIndex + 1] : eventIndex < 0 ? HISTORY_EVENTS[0] : null;
  const approx = year < 1900;

  return (
    <div className="panel-body history-panel">
      <div className="kicker">The oil age, year by year</div>
      <h2 className="history-year">{year}</h2>
      <p className="muted small">
        Drag the timeline or press play to follow the industry from the first wells to today. Country bubbles show production; markers tell the story.
      </p>

      <div className="seg full" role="group" aria-label="Fuel">
        {FUELS.map((f) => (
          <button key={f} className={fuel === f ? 'on' : ''} onClick={() => onChange({ fuel: f })}>{FUEL_LABELS[f]}</button>
        ))}
      </div>

      {figYear < year && <p className="small">Production: {figYear} figures, the latest available. They do not show what has changed since.</p>}
      <div className="tiles">
        <Tile big text={world && world > 0 ? fmtEnergy(world, fuel).replace('≈ ', '') : '–'} label={`world ${FUEL_LABELS[fuel].toLowerCase()} production${approx ? ' (approx.)' : figYear < year ? ` in ${figYear}` : ''}`} />
        <Tile text={ranked[0] ? `${Math.round(ranked[0].share * 100)} %` : '–'} label={ranked[0] ? `${ranked[0].name}, largest producer` : 'no producer recorded'} color={fuel === 'gas' ? HC_COLORS.GAS : HC_COLORS.OIL} />
        <Tile text={String(producers || '–')} label="producing countries" />
        {prices && <PriceTile prices={prices} fuel={fuel} year={year} onOpen={() => scrollToPrices(pricesTop.current)} />}
      </div>

      {event && (
        <article className="story-card" style={{ borderLeftColor: EVENT_KIND_COLORS[event.kind] }}>
          <div className="story-meta">
            <span className="badge" style={{ borderColor: EVENT_KIND_COLORS[event.kind], color: EVENT_KIND_COLORS[event.kind] }}>{EVENT_KIND_LABELS[event.kind]}</span>
            <b>{event.year}</b>
            <span className="muted small">{event.place}</span>
          </div>
          <h3 className="story-title">{event.title}</h3>
          <p>{event.text}</p>
          <div className="story-actions">
            <button className="link-btn small" onClick={() => onPickEvent(event.id)}>Fly to</button>
            {event.fieldId && <button className="link-btn small" onClick={() => onShowField(event.fieldId!)}>Show field</button>}
            {event.url && <a className="small" href={event.url} target="_blank" rel="noreferrer">Wikipedia ↗</a>}
          </div>
          <div className="story-pager">
            <button className="btn story-nav" onClick={() => prev && onPickEvent(prev.id)} disabled={!prev} title={prev ? `${prev.year} · ${prev.title}` : undefined}>‹ {prev ? prev.year : 'Previous'}</button>
            <span className="small muted">{eventIndex + 1} / {HISTORY_EVENTS.length}{event.year < year ? ` · latest up to ${year}` : ''}</span>
            <button className="btn story-nav" onClick={() => next && onPickEvent(next.id)} disabled={!next} title={next ? `${next.year} · ${next.title}` : undefined}>{next ? next.year : 'Next'} ›</button>
          </div>
        </article>
      )}

      <h3>World production <span className="muted small">(<ByInput mouse="click" touch="tap" /> to jump)</span></h3>
      <div className="chart">
        <Charts height={150}>
          {({ Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
            <ResponsiveContainer width="100%" height={150}>
              <AreaChart
                data={chart}
                margin={{ top: 6, right: 4, left: -10, bottom: 0 }}
                onClick={(e) => { const y = Number((e as { activeLabel?: string | number } | null)?.activeLabel); if (Number.isFinite(y) && y > 0) onChange({ year: y, eventId: null, playing: false }); }}
              >
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="y" tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={40} />
                <Tooltip
                  contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                  formatter={(v: number, name: string, item: { payload?: { bcm?: number } }) => [name === 'Oil' ? `${v.toFixed(1)} million b/d` : `${v.toFixed(1)} million boe/d (${Math.round(item.payload?.bcm ?? 0).toLocaleString('en')} bcm/yr)`, name]}
                />
                <Area type="monotone" dataKey="oil" name="Oil" stroke={HC_COLORS.OIL} fill={HC_COLORS.OIL} fillOpacity={0.45} strokeWidth={1.2} isAnimationActive={false} />
                <Area type="monotone" dataKey="gas" name="Gas" stroke={HC_COLORS.GAS} fill={HC_COLORS.GAS} fillOpacity={0.35} strokeWidth={1.2} isAnimationActive={false} />
                <ReferenceLine x={figYear} stroke="var(--accent)" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Charts>
        <div className="chart-legend">
          <span><i style={{ background: HC_COLORS.OIL }} />Oil</span>
          <span><i style={{ background: HC_COLORS.GAS }} />Gas</span>
          <span className="muted">million barrels (of oil equivalent) per day</span>
        </div>
      </div>

      {prices && <HistoryPrices prices={prices} fuel={fuel} year={year} onYear={(y) => onChange({ year: y, eventId: null, playing: false })} top={pricesTop} wanted={pricesWanted} />}

      <ListHead title={`Largest producers in ${figYear}`} note="share of the world" />
      {ranked.length ? (
        <ol className="list bars static">
          {ranked.map((r) => (
            <li key={r.code} title={`${r.name} · ${fmtEnergy(r.value, fuel)}${r.approx ? ' (approximate)' : ''}`}>
              <span className="rank-name"><span className="rank-text">{r.name}{r.approx ? <span className="muted"> ~</span> : null}</span></span>
              <span className="rank-bar"><span style={{ width: `${(r.value / ranked[0].value) * 100}%`, background: fuel === 'gas' ? HC_COLORS.GAS : HC_COLORS.OIL }} /></span>
              <span className="rank-v">{Math.round(r.share * 100)} %</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted small">No country production recorded for {figYear}.</p>
      )}
      <div className="small muted right">{producers} producing countries</div>

      <p className="muted small">{data.note}</p>
      <p className="source small muted">
        Source: {data.source} Data: <a href={data.sourceUrl} target="_blank" rel="noreferrer">U.S. EIA</a> · <a href="https://ourworldindata.org/grapher/fossil-fuels?fuel=oil&amp;metric=production" target="_blank" rel="noreferrer">Our World in Data</a>. {data.licence}. Conversions to barrels and m³ are approximate.
      </p>
    </div>
  );
}
