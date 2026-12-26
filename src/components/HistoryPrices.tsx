import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import ByInput from './ByInput';
import ChartTable from './ChartTable';
import Charts from './Charts';
import Tile from './Tile';
import { HC_COLORS } from '../config/colors';
import { hint } from '../lib/glossary.ts';
import { BRENT_FROM, GAS_FROM, OIL_GRAPH_FROM, dollarTicks, gasRows, oilRows, priceIn, usd, usdExact, yearText } from '../lib/pricesCore.ts';
import { GAS_MARKETS } from './priceMarkets';
import type { HistoryFuel, PricesFile } from '../types';

const TICK = { fontSize: 11, fill: 'var(--muted)' };
const TOOLTIP = { background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 };
const HEIGHT = 170;

/** The year's price at the top of History: oil's, or US gas's. */
export function PriceTile({ prices, fuel, year }: { prices: PricesFile; fuel: HistoryFuel; year: number }) {
  const gas = fuel === 'gas';
  const p = priceIn(prices, gas ? 'gasUs' : 'oil', year);
  const running = yearText(prices, year) !== String(year);
  if (!p) return <Tile text="–" label={`no ${gas ? 'gas' : 'oil'} price known for ${year}`} />;
  return <Tile text={(gas ? usdExact : usd)(p.now)} label={`${gas ? 'per MMBtu of US gas' : 'a barrel of oil'}${running ? ' so far' : ''}, in ${prices.baseYear} dollars`} />;
}

interface Props {
  prices: PricesFile;
  fuel: HistoryFuel;
  year: number;
  onYear: (year: number) => void;
  /** opened to read the prices ("Through history" on the Prices page): they come into view, once */
  wanted: MutableRefObject<boolean>;
}

/** What oil and gas cost through history, with and without inflation. */
export default function HistoryPrices({ prices, fuel, year, onYear, wanted }: Props) {
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wanted.current) return;
    wanted.current = false;
    // only the panel: scrollIntoView would move the phone's sheet as well
    const panel = top.current?.closest('.panel-scroll');
    if (panel) panel.scrollTop += top.current!.getBoundingClientRect().top - panel.getBoundingClientRect().top;
  });
  /** a click on a graph goes to its year */
  const onClick = (e: unknown) => {
    const y = Number((e as { activeLabel?: string | number } | null)?.activeLabel);
    if (Number.isFinite(y) && y > 0) onYear(Math.round(y));
  };
  return (
    <div className="history-prices" ref={top}>
      {fuel !== 'gas' && <OilPrice prices={prices} year={year} onClick={onClick} />}
      {fuel !== 'oil' && <GasPrice prices={prices} year={year} onClick={onClick} />}
      <p className="small muted">
        Averages of a whole year, so short peaks do not show. {fuel !== 'gas' && <>The oil price is the US one until {BRENT_FROM - 1} and Brent from {BRENT_FROM}: two different oils. </>}
        Inflation is that of US consumer prices{fuel !== 'gas' && ', before 1913 an estimate'}.
      </p>
      <p className="source small muted">
        Prices: <a href="https://www.worldbank.org/en/research/commodity-markets" target="_blank" rel="noreferrer">World Bank Commodity Price Data</a> (CC BY 4.0)
        {fuel !== 'gas' && <>, before {BRENT_FROM} <a href="https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&amp;s=F000000__3&amp;f=A" target="_blank" rel="noreferrer">U.S. EIA</a></>}.
        {' '}Inflation: <a href="https://fred.stlouisfed.org/series/CPIAUCNS" target="_blank" rel="noreferrer">U.S. Bureau of Labor Statistics</a>
        {fuel !== 'gas' && <>, before 1913 from <a href="https://fraser.stlouisfed.org/title/handbook-labor-statistics-4025/handbook-labor-statistics-1973-499008" target="_blank" rel="noreferrer">its Handbook of 1973</a></>}.
      </p>
    </div>
  );
}

interface PartProps { prices: PricesFile; year: number; onClick: (e: unknown) => void }

/** Which oil the lines are, above the graph on both sides of the break: clear of the lines and of the year's mark. */
const breakLabel = ({ viewBox }: { viewBox?: { x?: number; y?: number } }) => (
  <g fontSize={11} fill="var(--muted)">
    <text x={(viewBox?.x ?? 0) - 6} y={(viewBox?.y ?? 0) - 6} textAnchor="end">US price</text>
    <text x={(viewBox?.x ?? 0) + 6} y={(viewBox?.y ?? 0) - 6}>Brent</text>
  </g>
);

function OilPrice({ prices, year, onClick }: PartProps) {
  const rows = useMemo(() => oilRows(prices), [prices]);
  const ticks = useMemo(() => dollarTicks(rows.flatMap((r) => [r.usNow ?? 0, r.brentNow ?? 0, r.brentThen ?? 0])), [rows]);
  const p = priceIn(prices, 'oil', year);
  const inflated = `in ${prices.baseYear} dollars`;
  const oilOf = (y: number) => (y < BRENT_FROM ? 'US price' : 'Brent');
  return (
    <>
      <h3>Oil price in {yearText(prices, year)} <span className="muted small">(<ByInput mouse="click" touch="tap" /> to jump)</span></h3>
      {p ? (
        <div className="tiles">
          <Tile big text={usd(p.now)} label={`a barrel ${inflated}`} />
          <Tile text={usd(p.then)} label="a barrel at the time" />
        </div>
      ) : <p className="small">{year < prices.from ? `No oil price is known before ${prices.from}.` : `No oil price for ${year} yet.`}</p>}
      {p && year < OIL_GRAPH_FROM && <p className="small muted">The graph starts in {OIL_GRAPH_FROM}: the first oil was so scarce that its price would flatten all that follows.</p>}
      <div className="chart">
        <div aria-hidden>
          <Charts height={HEIGHT}>
            {({ CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
              <ResponsiveContainer width="100%" height={HEIGHT}>
                <LineChart data={rows} margin={{ top: 18, right: 6, left: -10, bottom: 0 }} onClick={onClick}>
                  <CartesianGrid stroke="var(--grid)" vertical={false} />
                  <XAxis dataKey="y" type="number" domain={[OIL_GRAPH_FROM, prices.to]} ticks={[1880, 1900, 1920, 1940, 1960, 1980, 2000, 2020]} tick={TICK} tickLine={false} axisLine={false} interval={0} />
                  <YAxis domain={[0, ticks.at(-1)!]} ticks={ticks} tick={TICK} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `$${v}`} />
                  <Tooltip
                    contentStyle={TOOLTIP}
                    labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                    itemStyle={{ color: 'var(--text)' }}
                    labelFormatter={(y: number) => `${yearText(prices, y)} · ${oilOf(y)}`}
                    formatter={(v: number, name: string) => [`${usd(v)} a barrel`, name]}
                  />
                  <ReferenceLine x={BRENT_FROM - 0.5} stroke="var(--muted)" strokeWidth={1} label={breakLabel} />
                  {(['us', 'brent'] as const).map((oil) => (
                    <Line key={`${oil}Now`} type="linear" dataKey={`${oil}Now`} name={inflated} stroke={HC_COLORS.OIL} strokeWidth={2} dot={false} isAnimationActive={false} />
                  ))}
                  {(['us', 'brent'] as const).map((oil) => (
                    <Line key={`${oil}Then`} type="linear" dataKey={`${oil}Then`} name="at the time" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                  ))}
                  {year >= OIL_GRAPH_FROM && year <= prices.to && <ReferenceLine x={year} stroke="var(--accent)" strokeWidth={1.5} />}
                </LineChart>
              </ResponsiveContainer>
            )}
          </Charts>
        </div>
        <ChartTable
          caption={`Oil price a year, dollars a barrel, ${inflated} and at the time`}
          rows={rows.flatMap(({ y }) => { const v = priceIn(prices, 'oil', y); return v ? [[yearText(prices, y), `${oilOf(y)}: ${usd(v.now)} ${inflated}, ${usd(v.then)} at the time`] as [string, string]] : []; })}
        />
        <div className="chart-legend">
          <span><i style={{ background: HC_COLORS.OIL }} />{inflated}</span>
          <span><i className="dashed" />at the time</span>
          <span className="muted" {...hint('brent')}>$ a barrel</span>
        </div>
      </div>
    </>
  );
}

function GasPrice({ prices, year, onClick }: PartProps) {
  const [inflationOut, setInflationOut] = useState(true);
  const rows = useMemo(() => gasRows(prices, inflationOut), [prices, inflationOut]);
  const ticks = useMemo(() => dollarTicks(rows.flatMap((r) => [r.us ?? 0, r.europe ?? 0, r.japan ?? 0])), [rows]);
  const dollars = inflationOut ? `in ${prices.baseYear} dollars` : 'at the time';
  return (
    <>
      <h3>Gas price in {yearText(prices, year)} <span className="muted small">(<ByInput mouse="click" touch="tap" /> to jump)</span></h3>
      {year < GAS_FROM ? <p className="small">The gas prices start in {GAS_FROM}.</p> : year > prices.to ? <p className="small">No gas prices for {year} yet.</p> : (
        <div className="tiles thirds">
          {GAS_MARKETS.map((m) => {
            const p = priceIn(prices, m.series, year);
            return <Tile key={m.id} text={p ? usdExact(inflationOut ? p.now : p.then) : '–'} label={<><i className="price-key" style={{ background: m.color }} />{m.name}</>} />;
          })}
        </div>
      )}
      <div className="chart">
        <div className="chart-controls">
          <div className="seg" role="group" aria-label="Dollars">
            <button className={inflationOut ? 'on' : ''} aria-pressed={inflationOut} onClick={() => setInflationOut(true)}>In {prices.baseYear} dollars</button>
            <button className={inflationOut ? '' : 'on'} aria-pressed={!inflationOut} onClick={() => setInflationOut(false)}>At the time</button>
          </div>
        </div>
        <div aria-hidden>
          <Charts height={HEIGHT}>
            {({ CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
              <ResponsiveContainer width="100%" height={HEIGHT}>
                <LineChart data={rows} margin={{ top: 6, right: 6, left: -10, bottom: 0 }} onClick={onClick}>
                  <CartesianGrid stroke="var(--grid)" vertical={false} />
                  <XAxis dataKey="y" type="number" domain={[GAS_FROM, prices.to]} ticks={[1960, 1970, 1980, 1990, 2000, 2010, 2020]} tick={TICK} tickLine={false} axisLine={false} interval={0} />
                  <YAxis domain={[0, ticks.at(-1)!]} ticks={ticks} tick={TICK} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `$${v}`} />
                  <Tooltip
                    contentStyle={TOOLTIP}
                    labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                    itemStyle={{ color: 'var(--text)' }}
                    labelFormatter={(y: number) => `${yearText(prices, y)}, ${dollars}`}
                    formatter={(v: number, name: string) => [`${usdExact(v)} per MMBtu`, name]}
                  />
                  {GAS_MARKETS.map((m) => <Line key={m.id} type="linear" dataKey={m.id} name={m.name} stroke={m.color} strokeWidth={2} dot={false} isAnimationActive={false} />)}
                  {year >= GAS_FROM && year <= prices.to && <ReferenceLine x={year} stroke="var(--accent)" strokeWidth={1.5} />}
                </LineChart>
              </ResponsiveContainer>
            )}
          </Charts>
        </div>
        <ChartTable
          caption={`Gas price a year, dollars per million Btu, ${dollars}`}
          rows={rows.map((r) => [yearText(prices, r.y), GAS_MARKETS.flatMap((m) => (r[m.id] == null ? [] : [`${m.name} ${usdExact(r[m.id]!)}`])).join(', ')])}
        />
        <div className="chart-legend">
          {GAS_MARKETS.map((m) => <span key={m.id}><i style={{ background: m.color }} />{m.name}</span>)}
          <span className="muted" {...hint('mmbtu')}>$ per MMBtu</span>
        </div>
      </div>
    </>
  );
}
