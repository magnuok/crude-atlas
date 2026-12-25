import Charts from './Charts';

interface Props {
  /** one row per year `y`; null = no figure */
  rows: { y: number; [key: string]: number | null }[];
  /** bottom to top */
  series: { key: string; name: string; color: string; opacity: number }[];
  /** beside the legend: "TWh a year" */
  unit: string;
  /** a value with its unit, in the tooltip */
  text: (v: number | null) => string;
}

/** Years stacked by fuel, in the country report. The names of the colours stand above the chart. */
export default function StackedAreas({ rows, series, unit, text }: Props) {
  // Recharts leaves a missing value out of its tooltip: it draws a 0, and the tooltip reads what the row says
  const data = rows.map((row) => ({ y: row.y, row, ...Object.fromEntries(series.map((s) => [s.key, row[s.key] ?? 0])) }));
  return (
    <div className="report-chart">
      <div className="report-legend small" aria-hidden>
        {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.name}</span>)}
        <span className="muted">{unit}</span>
      </div>
      <Charts height={220}>
        {({ Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="y" tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={44} unit="" />
              <Tooltip
                contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                formatter={(_v: number, n: string, item: { dataKey?: string | number; payload?: { row: Props['rows'][number] } }) => [text(item.payload?.row[String(item.dataKey)] ?? null), n]}
              />
              {series.map((s) => (
                <Area key={s.key} type="monotone" stackId="1" dataKey={s.key} name={s.name} stroke="var(--panel-solid)" strokeWidth={2} fill={s.color} fillOpacity={s.opacity} isAnimationActive={false} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </Charts>
    </div>
  );
}
