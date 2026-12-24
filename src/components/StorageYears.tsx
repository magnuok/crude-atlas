import Charts from './Charts';
import ChartTable from './ChartTable';
import { ESTIMATE_OPACITY } from '../map/emissionCircle.ts';
import { co2Rows, co2Text, co2Unit } from '../../shared/siteEmissionsCore.ts';
import { STORAGE_COLOR, measureText, missingText, repeatedText, spreadText, yearsTitle } from '../../shared/storageCore.ts';

/** A project of the London Register (scripts/storageRegister.mjs), as the fact box gets it */
export interface StorageProject {
  stage?: unknown;
  latest: number;
  year: number;
  since?: string;
  /** Mt since the first year */
  total?: number;
  years: { from: number; mt: (number | null)[] };
  /** years that are a published total spread evenly */
  spread?: number[];
  /** years with a figure the register repeats, not measured each year */
  repeated?: number[];
  /** the latest figure is such a one: there is no total */
  typical?: boolean;
  /** what the figure measures, in the project's own words */
  says?: string;
  measure?: string;
  mixed?: boolean;
  natural?: string;
}

/** CO₂ put underground a year: the latest figure, the total, every year, and what the figure measures. */
export default function StorageYears({ p }: { p: StorageProject }) {
  const { from, mt } = p.years;
  const unit = co2Unit(mt);
  const spread = new Set(p.spread);
  const repeated = new Set(p.repeated);
  const rows = co2Rows({ from, vols: mt, year: p.year }).map((r) => ({
    ...r, v: r.v == null ? null : unit === 'kt' ? r.v * 1000 : r.v, faint: spread.has(Number(r.year)) ? 'CO₂, from a total' : repeated.has(Number(r.year)) ? 'CO₂, not measured that year' : null,
  }));
  const measures = measureText(p);
  const about = [missingText(p), spreadText(p.spread), repeatedText(p.repeated)].filter(Boolean).join(' ');
  return (
    <>
      <div className="tiles">
        <div className="tile big">
          <div className="tile-v">{co2Text(p.latest)}</div>
          <div className="tile-l">CO₂ {p.typical ? 'a year' : `in ${p.year}`}</div>
        </div>
        {p.total != null && p.since !== String(p.year) && (
          <div className="tile">
            <div className="tile-v">{co2Text(p.total)}</div>
            <div className="tile-l">since {p.since}</div>
          </div>
        )}
      </div>
      {rows.length > 1 && (
        <>
          <h3>{yearsTitle(p)} <span className="muted small">({unit} CO₂ a year)</span></h3>
          <ChartTable caption={`${yearsTitle(p)}, CO₂ a year`} rows={rows.map((r) => [String(r.year), r.v == null ? 'no figure' : `${co2Text(unit === 'kt' ? r.v / 1000 : r.v)}${r.faint ? r.faint.replace('CO₂', '') : ''}`])} />
          <div style={{ height: 150 }} aria-hidden="true">
            <Charts height="100%">
              {({ Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
                <ResponsiveContainer>
                  <BarChart data={rows} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
                    <XAxis dataKey="year" tick={{ fontSize: 10 }} interval="equidistantPreserveStart" minTickGap={12} />
                    <YAxis tick={{ fontSize: 10 }} unit={` ${unit}`} width={64} />
                    <Tooltip formatter={(v: number, _name: unknown, item: { payload?: { faint?: string | null } }) => [co2Text(unit === 'kt' ? v / 1000 : v), item.payload?.faint ?? 'CO₂']} />
                    <Bar dataKey="v" fill={STORAGE_COLOR} radius={[3, 3, 0, 0]}>
                      {rows.map((r) => <Cell key={r.year} fillOpacity={r.faint ? ESTIMATE_OPACITY : 1} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Charts>
          </div>
        </>
      )}
      {about && <p className="small muted">{about}</p>}
      {p.stage === 'Oil recovery' && <p className="small">CO₂ is pumped into the field to get more oil out. {measures}</p>}
      {p.natural && (
        <p className="small">
          Some of it is taken from <a href={p.natural} target="_blank" rel="noreferrer">natural underground deposits ↗</a>.
        </p>
      )}
    </>
  );
}
