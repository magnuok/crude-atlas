import { niceName } from '../../shared/names.ts';
import { useMemo, useState, type ReactNode } from 'react';
import Charts from './Charts';
import { COMPANY_COLORS, HC_COLORS, HC_FALLBACK } from '../config/colors';
import { fmt, msm3ToKboed } from '../lib/format';
import { fmtCutoff } from '../lib/sourceCredits';
import type { Company } from '../types';
import ListHead from './ListHead';
import RowButton from './RowButton';
import { Term } from './Hint';
import { HINTS, hint } from '../lib/glossary.ts';
import { companyPeriod, type CompanyInPlace, type CompanyMetric } from '../../shared/placeCore.ts';

type Metric = CompanyMetric;
const METRICS: { id: Metric; label: string; sub?: string; unit: string; conv: (v: number) => number }[] = [
  { id: 'equity12', label: 'Equity', unit: 'kboe/d', conv: (v) => msm3ToKboed(v, 365) },
  { id: 'operated12', label: 'Operated', unit: 'kboe/d', conv: (v) => msm3ToKboed(v, 365) },
  { id: 'remainingNet', label: 'Net reserves', sub: 'Norwegian shelf only', unit: 'MSm³ o.e.', conv: (v) => v },
];
const valueOf = (x: CompanyInPlace, m: Metric) => (m === 'equity12' ? x.equity : m === 'operated12' ? x.operated : x.reserves);

export function companyColor(rank: number) {
  return rank < COMPANY_COLORS.length ? COMPANY_COLORS[rank] : '#64748b';
}

/** List / treemap of the companies in the panel's place: who are the big players vs the long tail? */
const RANK_MAX = 150;

export function CompanyList({ ranked, placeName, world, basis, basisKind, metrics, cutoff, note, onPick }: {
  /** the companies with their numbers in the place; null while loading */
  ranked: CompanyInPlace[] | null;
  /** "Norway", "Map area · …" */
  placeName: string;
  world: boolean;
  /** what the numbers rest on ("Reported data: Sodir") */
  basis: string;
  /** how much of the place is reported month by month (placeCore dataBasis) */
  basisKind: Parameters<typeof companyPeriod>[0];
  /** the measures the place has data for */
  metrics: Metric[];
  cutoff: string;
  note: string;
  onPick: (id: string) => void;
}) {
  const [chosen, setMetric] = useState<Metric>('equity12');
  const metric = metrics.includes(chosen) ? chosen : 'equity12';
  const m = METRICS.find((x) => x.id === metric)!;

  const list = useMemo(
    () => (ranked ? ranked.filter((x) => valueOf(x, metric) > 0).sort((a, b) => valueOf(b, metric) - valueOf(a, metric)) : []),
    [ranked, metric],
  );
  /** colours by equity rank in the place: the same company keeps its colour when the metric changes */
  const placeRank = useMemo(() => new Map([...(ranked ?? [])].sort((a, b) => b.equity - a.equity).map((x, i) => [x.c.id, i] as const)), [ranked]);
  if (!ranked) return <div className="panel-body muted">Loading…</div>;

  const total = list.reduce((sum, x) => sum + valueOf(x, metric), 0) || 1;
  const top = (n: number) => list.slice(0, n).reduce((sum, x) => sum + valueOf(x, metric), 0) / total;
  const color = (id: string) => companyColor(placeRank.get(id) ?? 99);

  const TOP_N = 10;
  const treeData = [
    ...list.slice(0, TOP_N).map((x) => ({ name: x.c.short, id: x.c.id, size: m.conv(valueOf(x, metric)), fill: color(x.c.id) })),
    ...(list.length > TOP_N
      ? [{ name: `${list.length - TOP_N} others`, id: '', size: m.conv(list.slice(TOP_N).reduce((sum, x) => sum + valueOf(x, metric), 0)), fill: '#475569' }]
      : []),
  ];
  const max = list[0] ? valueOf(list[0], metric) : 1;

  return (
    <div className="panel-body companies-list">
      <h2 className="companies-title">Who produces {world ? 'in the world' : `in ${placeName}`}? <span className="muted small"><Term k={m.id === 'remainingNet' ? 'msm3' : 'kboed'}>{m.unit}</Term></span></h2>
      {metrics.length > 1 && (
        <div className="seg full metric-seg">
          {METRICS.filter((x) => metrics.includes(x.id)).map((x) => (
            <button key={x.id} className={metric === x.id ? 'on' : ''} onClick={() => setMetric(x.id)} {...hint(x.id, { note: x.id === 'remainingNet' ? undefined : companyPeriod(basisKind, x.id === 'equity12') })}>
              {x.label}{x.sub && <span className="seg-sub">{x.sub}</span>}
            </button>
          ))}
        </div>
      )}
      {/* always there: phones have no hover, and the difference decides what the list says */}
      <p className="metric-means small muted">{HINTS[metric].text}</p>

      {list.length === 0 ? (
        <p className="muted">No company numbers for this place in the data. {basis ? `${basis}.` : ''}</p>
      ) : (
        <>
          <ol className="list bars">
            {list.slice(0, RANK_MAX).map((x) => {
              const v = valueOf(x, metric);
              return (
                <li key={x.c.id} onClick={() => onPick(x.c.id)} title={x.c.name}>
                  <RowButton className="rank-name">
                    <i style={{ background: color(x.c.id) }} />
                    <span className="rank-text">{x.c.short}</span>
                  </RowButton>
                  <span className="rank-bar">
                    <span style={{ width: `${Math.max(0.8, (v / max) * 100)}%`, background: color(x.c.id) }} />
                  </span>
                  <span className="rank-v">{fmt(m.conv(v), m.conv(v) < 10 ? 1 : 0)}</span>
                </li>
              );
            })}
          </ol>
          {list.length > RANK_MAX && <p className="small muted">Top {RANK_MAX} of {list.length} – search for any company by name.</p>}
          <p className="muted small" title={`Latest month per source: ${cutoff}`}>{metric === 'remainingNet' ? '' : `${companyPeriod(basisKind, metric === 'equity12')} `}{basis ? `${basis}. ` : ''}{latestData(cutoff)}</p>
          <div className="tiles">
            <div className="tile big">
              <div className="tile-v">{fmt(top(3) * 100, 0)} %</div>
              <div className="tile-l">held by top 3</div>
            </div>
            <div className="tile">
              <div className="tile-v">{list.length}</div>
              <div className="tile-l">companies</div>
            </div>
            <div className="tile">
              <div className="tile-v">{fmt(top(10) * 100, 0)} %</div>
              <div className="tile-l">held by top 10</div>
            </div>
          </div>


          <h3>Shares</h3>
          <div className="treemap">
            <Charts height={210}>
              {({ ResponsiveContainer, Treemap }) => (
                <ResponsiveContainer width="100%" height={210}>
                  <Treemap
                    data={treeData}
                    dataKey="size"
                    isAnimationActive={false}
                    stroke="var(--panel-solid)"
                    content={<TreeCell onPick={onPick} total={treeData.reduce((sum, d) => sum + d.size, 0)} />}
                  />
                </ResponsiveContainer>
              )}
            </Charts>
          </div>
        </>
      )}
      <p className="source small muted">{note} Petoro manages the Norwegian State's Direct Financial Interest (SDFI).</p>
    </div>
  );
}

 
function TreeCell(props: any) {
  const { x, y, width, height, name, fill, id, size, onPick, total } = props;
  if (width <= 0 || height <= 0) return null;
  const pct = total ? (size / total) * 100 : 0;
  // dark text on light tiles, white on dark ones; names cut to the tile's width (about 7 px a letter)
  const ink = luminance(String(fill)) > 0.45 ? '#0b1220' : '#ffffff';
  const room = Math.floor((width - 10) / 7);
  const label = String(name).length > room ? `${String(name).slice(0, Math.max(1, room - 1)).trimEnd()}…` : String(name);
  return (
    <g onClick={() => id && onPick(id)} style={{ cursor: id ? 'pointer' : 'default' }}>
      <rect x={x} y={y} width={width} height={height} fill={fill} fillOpacity={0.85} stroke="var(--panel-solid)" strokeWidth={2} rx={4} />
      <title>{`${name} · ${fmt(pct, 1)} %`}</title>
      {width > 46 && height > 28 && (
        <>
          <text x={x + 6} y={y + 16} fill={ink} stroke="none" fontSize={12} fontWeight={700}>{label}</text>
          {height > 36 && <text x={x + 6} y={y + 30} fill={ink} stroke="none" fontSize={11} opacity={0.85}>{fmt(pct, pct < 10 ? 1 : 0)} %</text>}
        </>
      )}
    </g>
  );
}

/** Company profile */
export function CompanyDetail({
  company,
  rank,
  onBack,
  onPickField,
  star,
  wide = false,
  countries = [],
}: {
  company: Company;
  rank: number;
  onBack: () => void;
  onPickField: (id: string) => void;
  /** ☆ in the head (Mine) */
  star?: ReactNode;
  /** a wide panel or a full page: larger chart, where the company produces */
  wide?: boolean;
  /** its equity production per country, largest first (names resolved) */
  countries?: { name: string; v: number; share: number; fields: number }[];
}) {
  const c = company;
  const color = companyColor(rank);
  // a year still being reported would end the curve in a fall that is not there
  const through = c.yearlyThrough ?? Infinity;
  const unfinished = c.yearly.filter((y) => y.y > through).map((y) => y.y);
  const history = c.yearly.filter((y) => y.y >= 1990 && y.y <= through).map((y) => ({ t: String(y.y), v: msm3ToKboed(y.oe, 365) }));
  const maxNet = Math.max(...c.fields.map((f) => f.oe12 * (f.share ?? 0)), 0.0001);

  return (
    <div className="panel-body">
      <div className="detail-head">
        <button className="back" onClick={onBack}>← All companies</button>
        {star}
      </div>
      <div className="kicker"><i className="dot" style={{ background: color }} />Company · #{rank + 1} worldwide by equity production</div>
      <h2>{c.name}</h2>

      <div className="cols">
      <div>
      <div className="tiles">
        <div className="tile big">
          <div className="tile-v">{fmt(msm3ToKboed(c.equity12, 365), 1)}</div>
          <div className="tile-l"><Term k="kboed">kboe/d</Term> <Term k="equity12">equity</Term></div>
        </div>
        <div className="tile">
          <div className="tile-v">{fmt(msm3ToKboed(c.operated12, 365), 0)}</div>
          <div className="tile-l">kboe/d <Term k="operated12">operated</Term></div>
        </div>
        {c.remainingNet > 0 && (
          <div className="tile">
            <div className="tile-v">{fmt(c.remainingNet, 1)}</div>
            <div className="tile-l">MSm³ o.e. net reserves (Norwegian shelf)</div>
          </div>
        )}
      </div>
      <p className="small muted">
        Partner in <b>{c.fields.length}</b> fields, operator of <b>{c.operatedFields}</b>. Fields where the company holds a share are
        highlighted on the map with the facilities and pipelines it operates or that serve its fields; bubble size = net production.
      </p>
      {(c.members?.length ?? 0) > 1 && (
        <p className="small muted" title={c.members!.join('\n')}>
          Listed in the sources as {c.members!.slice(0, 4).join(', ')}
          {c.members!.length > 4 ? ` and ${c.members!.length - 4} more` : ''}.
        </p>
      )}

      {history.some((h) => h.v > 0) && (
        <>
          <h3>Equity production history <span className="muted small">(current ownership)</span></h3>
          <div className="chart">
            <Charts height={wide ? 260 : 150}>
              {({ Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
                <ResponsiveContainer width="100%" height={wide ? 260 : 150}>
                  <AreaChart data={history} margin={{ top: 6, right: 4, left: -6, bottom: 0 }}>
                    <CartesianGrid stroke="var(--grid)" vertical={false} />
                    <XAxis dataKey="t" tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={44}
                      tickFormatter={(v: number) => (v >= 1000 ? `${fmt(v / 1000, 1)}k` : fmt(v, 0))} />
                    <Tooltip contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                      formatter={(v: number) => [`${fmt(v, 1)} kboe/d`, 'Equity']} />
                    <Area dataKey="v" stroke={color} fill={color} fillOpacity={0.4} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </Charts>
            {unfinished.length > 0 && <p className="chart-note small muted">{unfinished.join(' and ')} not shown: the year is not reported in full yet.</p>}
          </div>
        </>
      )}

      {wide && countries.length > 0 && (
        <>
          <ListHead title="Where it produces" note="share of its equity production" />
          <ol className="list bars static">
            {countries.slice(0, 12).map((x) => (
              <li key={x.name}>
                <span className="rank-name"><span className="rank-text">{x.name}</span></span>
                <span className="rank-bar"><span style={{ width: `${(x.v / countries[0].v) * 100}%`, background: color }} /></span>
                <span className="rank-v">{fmt(x.share * 100, x.share < 0.01 ? 1 : 0)} % <span className="muted">· {x.fields} field{x.fields === 1 ? '' : 's'}</span></span>
              </li>
            ))}
          </ol>
        </>
      )}
      </div>
      <div>
      <ListHead title="Field portfolio" note={<>share, net <Term k="kboed">kboe/d</Term></>} />
      <ul className="list portfolio">
        {c.fields.map((f) => {
          const net = f.oe12 * ((f.share ?? 0) / 100);
          return (
            <li key={f.id} onClick={() => onPickField(f.id)}>
              <RowButton className="rank-name">
                <i style={{ background: HC_COLORS[f.hc] ?? HC_FALLBACK }} />
                <span className="rank-text">{niceName(f.name)}</span>
                {f.operator && <span className="op-badge" title="Operator">OP</span>}
              </RowButton>
              {f.share == null
                ? <span className="rank-v muted no-share">share not known</span>
                : <>
                  <span className="rank-v muted">{fmt(f.share, 1)} %</span>
                  <span className="rank-bar"><span style={{ width: `${(net / (maxNet / 100)) * 100}%`, background: color }} /></span>
                </>}
              <span className="rank-v">{net > 0 ? fmt(msm3ToKboed(net, 365), 1) : '–'}</span>
            </li>
          );
        })}
      </ul>
      </div>
      </div>
    </div>
  );
}

/** Relative luminance (0–1) of a #rrggbb colour */
function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** "2026-09 / 2026-08 / 2025" → "Latest data: Sep 2026." */
function latestData(cutoff: string): string {
  const latest = cutoff.split('/').map((s) => s.trim()).filter(Boolean).sort().at(-1);
  return latest ? `Latest data: ${fmtCutoff(latest)}.` : '';
}
