import { useMemo } from 'react';
import BackRow from './BackRow';
import ChartTable from './ChartTable';
import Charts from './Charts';
import ListHead from './ListHead';
import Tile from './Tile';
import { GAS_MARKETS } from './priceMarkets';
import { HC_COLORS } from '../config/colors';
import { hint } from '../lib/glossary.ts';
import { GAS_FROM, OIL_GRAPH_FROM, changeText, dateText, dayRows, gasRatios, latest, notUpToDate, rowPrices, usGas, usdExact, yearBefore } from '../lib/pricesCore.ts';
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
  const ratio = gasRatios(live);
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
          <ListHead title="Gas has no world price" note={<span {...hint('mmbtu')}>$ per MMBtu</span>} action={`Since ${GAS_FROM} ›`} onAction={() => onHistory('gas')} />
          <div className="tiles thirds">
            {GAS_MARKETS.map((m) => {
              const p = gas[m.id];
              return <Tile key={m.id} text={p ? usdExact(p.value) : '–'} label={<>{m.name}<Day of={p} /></>} />;
            })}
          </div>
          <p className="small">
            {ratio && <>In {monthName(ratio.month)} gas cost {times(ratio.europe)} as much in Europe as in the US, and {times(ratio.japan)} as much in Japan. </>}
            Gas is dear to move, by pipeline or cooled down on ships (LNG), so each market has a price of its own.
          </p>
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
const LiveLink = () => <a href={LIVE_URL} target="_blank" rel="noreferrer">Live prices ↗</a>;
const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
const times = (n: number) => (Math.round(n) === n || n >= 10 ? `${Math.round(n)} times` : `${n.toFixed(1)} times`);

/** Brent and WTI, day by day over twelve months. */
function YearOfOil({ live }: { live: LivePrices }) {
  const rows = useMemo(() => dayRows(live), [live]);
  /** every other month, on its first day */
  const ticks = useMemo(() => {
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
  const has = { brent: rows.some((r) => r.brent != null), wti: rows.some((r) => r.wti != null) };
  const month = (t: number) => new Date(t).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return (
    <div className="chart">
      <div aria-hidden>
        <Charts height={HEIGHT}>
          {({ CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
            <ResponsiveContainer width="100%" height={HEIGHT}>
              <LineChart data={rows} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} ticks={ticks} tickFormatter={month} tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} interval={0} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `$${v}`} />
                <Tooltip
                  contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text)' }}
                  labelFormatter={day}
                  formatter={(v: number, name: string) => [`${usdExact(v)} a barrel`, name]}
                />
                {has.wti && <Line key="wti" type="linear" dataKey="wti" name="WTI" stroke="var(--muted)" strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} />}
                {has.brent && <Line key="brent" type="linear" dataKey="brent" name="Brent" stroke={HC_COLORS.OIL} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />}
              </LineChart>
            </ResponsiveContainer>
          )}
        </Charts>
      </div>
      <ChartTable
        caption="Brent and WTI over the last twelve months, dollars a barrel"
        rows={rows.map((r) => [day(r.t), [r.brent != null && `Brent ${usdExact(r.brent)}`, r.wti != null && `WTI ${usdExact(r.wti)}`].filter(Boolean).join(', ')])}
      />
      <div className="chart-legend">
        {has.brent && <span><i style={{ background: HC_COLORS.OIL }} />Brent</span>}
        {has.wti && <span><i style={{ background: 'var(--muted)' }} />WTI</span>}
        <span className="muted">the last 12 months</span>
      </div>
    </div>
  );
}
