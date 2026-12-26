import { useMemo } from 'react';
import BackRow from './BackRow';
import ChartTable from './ChartTable';
import Charts from './Charts';
import ListHead from './ListHead';
import Tile from './Tile';
import { GAS_MARKETS, MMBTU } from './priceMarkets';
import { HC_COLORS } from '../config/colors';
import { hint } from '../lib/glossary.ts';
import { GAS_FROM, OIL_GRAPH_FROM, changeText, dateText, dayRows, dollarTicks, gasMonths, latest, notUpToDate, rowPrices, usGas, usdExact, yearBefore } from '../lib/pricesCore.ts';
import type { LivePrices, WorldFuel } from '../types';

/** A market site with the prices of this minute, for those who need them: a plain link, nothing is loaded from it. */
const LIVE_URL = 'https://www.tradingview.com/markets/futures/quotes-energy/';
const HEIGHT = 170;

/** The latest prices for the fuel chosen, under the fuel switch of Countries & trade; opens the Prices page. */
export function PriceRow({ live, fuel, onOpen }: { live: LivePrices; fuel: WorldFuel; onOpen: () => void }) {
  const prices = rowPrices(live, fuel);
  if (!prices.length) return null;
  return (
    <button type="button" className="price-row" onClick={onOpen}>
      {prices.map((p) => <span key={p.name}>{p.name} <b>{usdExact(p.value)}</b> <span className="muted small">{dateText(p.date)}</span></span>)}
      <span className="more-link">Prices ›</span>
    </button>
  );
}

interface Props {
  /** null while loading, 'missing' when they cannot be had */
  live: LivePrices | null | 'missing';
  onBack: () => void;
  /** to the prices through history */
  onHistory: (fuel: WorldFuel) => void;
}

/** What oil and gas cost now, market by market. Every price has its day or month: none of them is live. */
export default function Prices({ live, onBack, onHistory }: Props) {
  if (!live || live === 'missing') return (
    <div className="panel-body">
      <BackRow label="World" onBack={onBack} />
      <h2>Oil and gas prices</h2>
      {live ? (
        <>
          <p>The latest prices could not be loaded. <LiveLink /></p>
          <p><button className="link-btn inline" onClick={() => onHistory('oil')}>Prices through history ›</button></p>
        </>
      ) : <p className="muted">Loading the prices…</p>}
    </div>
  );
  const brent = latest(live.daily.brent), wti = latest(live.daily.wti), before = yearBefore(live.daily.brent);
  const change = brent && before && changeText(brent.value, before.value);
  const gas = { us: usGas(live), europe: latest(live.monthly.europe), japan: latest(live.monthly.japan) };
  return (
    <div className="panel-body prices">
      <BackRow label="World" onBack={onBack} />
      <div className="kicker">Prices</div>
      <h2>{brent ? `A barrel of Brent costs ${usdExact(brent.value)}${change ? `, ${change}` : ''}` : 'What oil and gas cost'}</h2>
      <p className="small muted">The latest official prices, with their day or month. <LiveLink /></p>
      {notUpToDate(live) && <p className="small trade-note">These prices are not up to date: the source has published nothing new for more than two weeks.</p>}
      <div className="cols">
        <div>
          <ListHead title="Oil" note={<span {...hint('brent')}>$ a barrel</span>} action={`Since ${OIL_GRAPH_FROM} ›`} onAction={() => onHistory('oil')} />
          <div className="tiles">
            {brent && <Tile big text={usdExact(brent.value)} label={<>Brent, the world’s main oil price<Day of={brent} /></>} />}
            {wti && <Tile text={usdExact(wti.value)} label={<>WTI, US crude<Day of={wti} /></>} />}
          </div>
          <YearOfOil live={live} />
        </div>
        <div>
          <ListHead title="Gas" note={<span {...hint('mmbtu')}>$ per MMBtu</span>} action={`Since ${GAS_FROM} ›`} onAction={() => onHistory('gas')} />
          <div className="tiles thirds">
            {GAS_MARKETS.map((m) => {
              const p = gas[m.id];
              return <Tile key={m.id} text={p ? usdExact(p.value) : '–'} label={<><i className="price-key" style={{ background: m.color }} />{m.name}<Day of={p} /></>} />;
            })}
          </div>
          <YearOfGas live={live} />
          <p className="small muted">{MMBTU}</p>
        </div>
      </div>
      <p className="source small muted">
        Brent, WTI and US gas (Henry Hub): a day’s price, from the U.S. Energy Information Administration through <a href="https://fred.stlouisfed.org/series/DCOILBRENTEU" target="_blank" rel="noreferrer">FRED</a> (public domain).
        Gas in Europe and Japan: the average of a month, <a href="https://www.worldbank.org/en/research/commodity-markets" target="_blank" rel="noreferrer">World Bank Commodity Price Data</a> (CC BY 4.0).
      </p>
    </div>
  );
}

/** A tile's price is from this day or month, on a line of its own. */
const Day = ({ of }: { of: { date: string } | null | undefined }) => (of ? <span className="price-day">{dateText(of.date)}</span> : null);
const LiveLink = () => <a className="live-link" href={LIVE_URL} target="_blank" rel="noreferrer">Live prices ↗</a>;

/** Brent and WTI, day by day over twelve months. */
function YearOfOil({ live }: { live: LivePrices }) {
  const rows = useMemo(() => dayRows(live), [live]);
  return (
    <YearGraph
      rows={rows}
      lines={[{ id: 'brent', name: 'Brent', color: HC_COLORS.OIL }, { id: 'wti', name: 'WTI', color: 'var(--muted)', thin: true }]}
      unit="a barrel" caption="Brent and WTI over the last twelve months, dollars a barrel" note="the last 12 months"
      when={(t) => dateIn(t, { day: 'numeric', month: 'short', year: 'numeric' })}
    />
  );
}

/** Gas in the three markets, month by month over twelve months. */
function YearOfGas({ live }: { live: LivePrices }) {
  const rows = useMemo(() => gasMonths(live), [live]);
  return (
    <YearGraph
      rows={rows} lines={GAS_MARKETS} fromZero
      unit="per MMBtu" caption="Gas in the US, Europe and Japan over the last twelve months, dollars per million Btu" note="monthly averages"
      when={(t) => dateIn(t, { month: 'long', year: 'numeric' })}
    />
  );
}

const dateIn = (t: number, parts: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-GB', { ...parts, timeZone: 'UTC' });

interface GraphLine<K extends string> { id: K; name: string; color: string; thin?: boolean }
interface YearGraphProps<K extends string> {
  rows: ({ t: number } & Partial<Record<K, number>>)[];
  /** the first one is drawn on top */
  lines: readonly GraphLine<K>[];
  unit: string;
  caption: string;
  note: string;
  /** a point's day or month in words */
  when: (t: number) => string;
  fromZero?: boolean;
}

/** Prices over a year, one line each. */
function YearGraph<K extends string>({ rows, lines, unit, caption, note, when, fromZero }: YearGraphProps<K>) {
  /** every other month, on its first day */
  const months = useMemo(() => {
    const out: number[] = [];
    if (!rows.length) return out;
    const from = new Date(rows[0].t), to = rows[rows.length - 1].t;
    for (let m = from.getUTCMonth() + 1; ; m += 2) {
      const t = Date.UTC(from.getUTCFullYear(), m, 1);
      if (t > to) return out;
      out.push(t);
    }
  }, [rows]);
  if (rows.length < 2) return null;
  const shown = lines.filter((l) => rows.some((r) => r[l.id] != null));
  const dollars = fromZero ? dollarTicks(rows.flatMap((r) => shown.map((l) => r[l.id] ?? 0))) : undefined;
  return (
    <div className="chart">
      <div aria-hidden>
        <Charts height={HEIGHT}>
          {({ CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
            <ResponsiveContainer width="100%" height={HEIGHT}>
              <LineChart data={rows} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={months} tickFormatter={(t: number) => dateIn(t, { month: 'short' })} tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} interval={0} />
                <YAxis domain={dollars ? [0, dollars.at(-1)!] : ['auto', 'auto']} ticks={dollars} tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `$${v}`} />
                <Tooltip
                  contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text)' }}
                  labelFormatter={when}
                  itemSorter={(i) => lines.findIndex((l) => l.id === i.dataKey)}
                  formatter={(v: number, name: string) => [`${usdExact(v)} ${unit}`, name]}
                />
                {[...shown].reverse().map((l) => <Line key={l.id} type="linear" dataKey={l.id} name={l.name} stroke={l.color} strokeWidth={l.thin ? 1.5 : 2} dot={false} connectNulls isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          )}
        </Charts>
      </div>
      <ChartTable caption={caption} rows={rows.map((r) => [when(r.t), shown.flatMap((l) => (r[l.id] == null ? [] : [`${l.name} ${usdExact(r[l.id]!)}`])).join(', ')])} />
      <div className="chart-legend">
        {shown.map((l) => <span key={l.id}><i style={{ background: l.color }} />{l.name}</span>)}
        <span className="muted">{note}</span>
      </div>
    </div>
  );
}
