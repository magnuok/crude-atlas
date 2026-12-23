import Charts from './Charts';
import StackedAreas from './StackedAreas';
import { EMISSION_COLOR, HC_COLORS } from '../config/colors';
import { burningRows, burningSum, estimateMt, latestBurning, mt, productionEmissions, reportedRows, worldShare } from '../lib/countryEmissions.ts';
import { pct } from '../lib/format';
import type { CountryEmissions, CountryEmissionsFile, WorldFuel } from '../types';

const withUnit = (v: string, unit: string) => (v === '–' ? v : `${v} ${unit}`);

/** "Emissions" in the country report: CO₂ from burning oil and gas and from flaring, and what producing them emits. */
export function EmissionsTab({ name, file, country }: {
  name: string;
  /** null while loading, 'missing' when the published data does not have it yet */
  file: CountryEmissionsFile | null | 'missing';
  country: CountryEmissions | null;
}) {
  if (file === 'missing') return <p className="muted">The emission figures arrive with the next data update.</p>;
  if (!file) return <p className="muted">Loading…</p>;
  const burning = latestBurning(country);
  if (!country || !burning) return <p className="muted">No emission figures for {name}.</p>;
  const share = worldShare(file, country);
  const production = productionEmissions(country);
  const reported = reportedRows(country);
  return (
    <>
      <section className="report-section">
        <h2>Burning oil and gas, {burning.year}</h2>
        <div className="report-tiles">
          {(['oil', 'gas', 'flaring'] as const).map((f) => <div key={f}><b>{withUnit(mt(burning[f]), 'Mt CO₂')}</b><span>{f}</span></div>)}
        </div>
        {share != null && <p className="small muted">{pct(share)} of the world’s CO₂ from oil, gas and flaring.</p>}
        <StackedAreas
          rows={burningRows(country).map(({ year, oil, gas, flaring }) => ({ y: year, oil, gas, flaring }))}
          series={[
            { key: 'oil', name: 'Oil', color: HC_COLORS.OIL, opacity: 0.75 },
            { key: 'gas', name: 'Gas', color: HC_COLORS.GAS, opacity: 0.6 },
            // not the map's orange for flaring: next to the red of gas the two can hardly be told apart
            { key: 'flaring', name: 'Flaring', color: EMISSION_COLOR, opacity: 0.75 },
          ]}
          unit="Mt CO₂ a year"
          text={(v) => withUnit(mt(v), 'Mt CO₂')}
        />
      </section>
      {production && (
        <section className="report-section">
          <h2>Producing oil and gas, {production.year}</h2>
          <div className="report-tiles emission-tiles">
            {production.reported && (
              <div>
                <b>{mt(production.reported.co2e)} Mt CO₂e</b>
                <span><strong>Reported · offshore only</strong></span>
                <span>{mt(production.reported.co2)} Mt CO₂ and {mt(production.reported.ch4Kt)} kt methane</span>
              </div>
            )}
            {production.estimate != null && (
              <div>
                <b>{estimateMt(production.estimate)} Mt CO₂e</b>
                <span><strong>Estimate · Climate TRACE</strong></span>
                <span>production and transport, on land and offshore; refineries not included</span>
              </div>
            )}
          </div>
          {reported.length > 1 && (
            <div className="report-columns emission-bars">
              <ReportedBars title="Reported CO₂, Mt a year" rows={reported.map((r) => ({ year: r.year, v: r.co2 }))} unit="Mt CO₂" />
              <ReportedBars title="Reported methane, kt a year" rows={reported.map((r) => ({ year: r.year, v: r.ch4 }))} unit="kt methane" />
            </div>
          )}
          <p className="small muted">The two parts overlap: gas burned on platforms and gas flared count in both, so they cannot be added together.</p>
        </section>
      )}
      <p className="small muted report-foot">
        Sources: <SourceLinks sources={file.sources} />. A country’s figure leaves out international shipping and aviation.
        {country.code === 'NOR' && (
          <> Norway’s own figure, which includes some plants on land: <a href="https://www.norskpetroleum.no/en/environment-and-technology/emissions-to-air/" target="_blank" rel="noreferrer">norskpetroleum.no</a>.</>
        )}
      </p>
    </>
  );
}

const SourceLinks = ({ sources }: { sources: CountryEmissionsFile['sources'] }) => (
  <>{sources.map((s, i) => <span key={s.name}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> ({s.licence})</span>)}</>
);

function ReportedBars({ title, rows, unit }: { title: string; rows: { year: number; v: number | null }[]; unit: string }) {
  return (
    <div>
      <div className="small muted">{title}</div>
      <Charts height={140}>
        {({ Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={3}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} width={32} />
              <Tooltip
                cursor={{ fill: 'var(--hover)' }}
                contentStyle={{ background: 'var(--panel-solid)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                itemStyle={{ color: 'var(--text)' }}
                formatter={(v: number) => [withUnit(mt(v), unit), 'Reported']}
              />
              <Bar dataKey="v" fill="var(--accent)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Charts>
    </div>
  );
}

const BURNING: Record<WorldFuel, string> = { oil: 'Burning oil', gas: 'Burning gas', total: 'Burning oil and gas, with flaring' };

/** The country page's short version: burning the chosen fuel, producing, and the way to the report. Nothing until there is data. */
export function EmissionsBlock({ file, code, fuel, onReport }: { file: CountryEmissionsFile | null | 'missing'; code: string; fuel: WorldFuel; onReport?: () => void }) {
  if (!file || file === 'missing') return null;
  const country = file.countries.find((c) => c.code === code) ?? null;
  const burning = latestBurning(country);
  if (!country || !burning) return null;
  const production = productionEmissions(country);
  return (
    <>
      <div className="kicker flow-title">Emissions</div>
      <dl className="facts">
        <div><dt>{BURNING[fuel]}, {burning.year}</dt><dd>{withUnit(mt(burningSum(burning, fuel)), 'Mt CO₂')}</dd></div>
        {production && (
          <div>
            <dt>Producing oil and gas, {production.year}</dt>
            <dd>{production.reported ? `${mt(production.reported.co2e)} Mt CO₂e, reported, offshore only` : `${estimateMt(production.estimate)} Mt CO₂e, estimate`}</dd>
          </div>
        )}
      </dl>
      <p className="source small muted">Emissions – sources: <SourceLinks sources={file.sources} />.</p>
      {onReport && <button className="link-btn small more-link" onClick={onReport}>Emissions in the country report ›</button>}
    </>
  );
}
