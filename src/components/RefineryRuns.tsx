import Charts from './Charts';
import ChartTable from './ChartTable';
import { SERIES } from '../config/colors';
import { ESTIMATE_OPACITY } from '../map/emissionCircle.ts';
import { fmt } from '../lib/format';

/** Climate TRACE's estimate for a refinery (scripts/refineryRuns.mjs): crude a year in thousand barrels a day, and what it emits */
export interface Runs {
  name: string;
  from: number;
  kbd: (number | null)[];
  cap: number | null;
  ghg: { id: string; mt: number; year: number };
}

/** The crude a refinery runs: the latest year, the share of its capacity, every year. */
export default function RefineryRuns({ runs }: { runs: Runs }) {
  const rows = runs.kbd.map((v, i) => ({ year: String(runs.from + i), v }));
  const last = rows.filter((r) => r.v != null).at(-1);
  if (!last) return null;
  return (
    <>
      <h3>Crude oil processed <span className="muted small">(thousand barrels a day)</span></h3>
      <div className="tiles">
        <div className="tile big">
          <div className="tile-v">{fmt(last.v, 0)}</div>
          <div className="tile-l">kb/d in {last.year}, estimate</div>
        </div>
        {runs.cap ? (
          <div className="tile">
            <div className="tile-v">{fmt(runs.cap, 0)}</div>
            <div className="tile-l">kb/d capacity</div>
          </div>
        ) : null}
      </div>
      <ChartTable caption="Crude oil processed a year, estimate" rows={rows.map((r) => [r.year, r.v == null ? 'no figure' : `${fmt(r.v, 0)} thousand barrels a day`])} />
      <div style={{ height: 150 }} aria-hidden="true">
        <Charts height="100%">
          {({ Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
            <ResponsiveContainer>
              <BarChart data={rows} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
                <XAxis dataKey="year" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={52} />
                <Tooltip formatter={(v: number) => [`${fmt(v, 0)} kb/d`, 'Crude, estimate']} />
                <Bar dataKey="v" fill={SERIES.oil} fillOpacity={ESTIMATE_OPACITY} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Charts>
      </div>
      <p className="muted small">
        Estimated by <a href="https://climatetrace.org/" target="_blank" rel="noreferrer">Climate TRACE ↗</a> ({runs.name}), not reported by the refinery.
      </p>
    </>
  );
}
