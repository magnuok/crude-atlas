import Charts from './Charts';
import ChartTable from './ChartTable';
import RowButton from './RowButton';
import { EMISSION_COLOR } from '../config/colors';
import { ESTIMATE_OPACITY } from '../map/emissionCircle.ts';
import { fmt } from '../lib/format';
import { co2Change, co2Notes, co2Rows, co2Text, co2Unit, lastFigure, type Co2, type Co2Line, type Co2Main, type SiteEmission } from '../../shared/siteEmissionsCore.ts';

/** CO₂ emitted by a field, platform or plant: in full where the figure belongs, a line with a link where it is part of another's. */
export default function SiteCo2({ sites, isField, onPick }: { sites: Co2[] | undefined; isField: boolean; onPick: (id: string) => void }) {
  if (!Array.isArray(sites) || !sites.length) return null;
  const mains = sites.filter((s): s is Co2Main => !!s.main);
  const lines = sites.filter((s): s is Co2Line => !s.main);
  // a field whose platforms have figures of their own lists them; everything else is part of a larger figure
  const own = isField ? lines.filter((l) => l.on && !l.on.includes('-field-')) : [];
  const partOf = lines.filter((l) => !own.includes(l));
  return (
    <>
      {mains.map((s) => <SiteCo2Full key={s.id} site={s} named={mains.length > 1} />)}
      {(own.length > 0 || partOf.length > 0) && !mains.length && <h3>CO₂ emitted</h3>}
      {partOf.map((l) => (
        <p className="small" key={l.id}>
          Part of the figure for {l.on ? <button type="button" className="row-btn link" onClick={() => onPick(l.on!)}>{l.name}</button> : l.name}: {figure(l)}
        </p>
      ))}
      {own.length > 0 && (
        <ul className="list wrap">
          {[...own].sort((a, b) => b.value - a.value).map((l) => (
            <li key={l.id} onClick={() => onPick(l.on!)}>
              <RowButton className="rank-name"><span className="rank-text">{l.name}<span className="muted small"> · {figure(l)}</span></span></RowButton>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const figure = (l: Co2Line) => `${co2Text(l.value)} in ${l.year}${l.estimated ? ' (estimate)' : ''}`;

/** The latest figure, the change, every year, who says so. */
export function SiteCo2Full({ site, named = false }: { site: SiteEmission; named?: boolean }) {
  const last = lastFigure(site);
  if (!last) return null;
  const change = co2Change(site);
  const unit = co2Unit(site.vols);
  const inUnit = (v: number) => (unit === 'kt' ? v * 1000 : v);
  const rows = co2Rows(site).map((r) => ({ ...r, v: r.v == null ? null : inUnit(r.v), estimated: !!site.modelled?.includes(Number(r.year)) }));
  return (
    <>
      <h3>CO₂ emitted{named ? ` – ${site.name}` : ''}</h3>
      <div className="tiles">
        <div className="tile big">
          <div className="tile-v">{co2Text(last.value)}</div>
          <div className="tile-l">CO₂ in {last.year}{site.modelled?.includes(last.year) ? ', estimate' : ''}</div>
        </div>
        {change != null && (
          <div className="tile">
            <div className="tile-v">{change > 0 ? '+' : ''}{fmt(change, 0)} %</div>
            <div className="tile-l">vs {last.year - 1}</div>
          </div>
        )}
      </div>
      {rows.length > 1 && <ChartTable caption="CO₂ emitted a year" rows={rows.map((r) => [String(r.year), r.v == null ? 'no figure' : `${co2Text(unit === 'kt' ? r.v / 1000 : r.v)}${r.estimated ? ', estimate' : ''}`])} />}
      {rows.length > 1 && (
        <div style={{ height: 150 }} aria-hidden="true">
          <Charts height="100%">
            {({ Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis }) => (
              <ResponsiveContainer>
                <BarChart data={rows} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
                  <XAxis dataKey="year" tick={{ fontSize: 10 }} interval="equidistantPreserveStart" minTickGap={12} />
                  <YAxis tick={{ fontSize: 10 }} unit={` ${unit}`} width={64} />
                  <Tooltip formatter={(v: number, _name: unknown, item: { payload?: { estimated?: boolean } }) => [co2Text(unit === 'kt' ? v / 1000 : v), item.payload?.estimated ? 'CO₂, estimate' : 'CO₂']} />
                  <Bar dataKey="v" fill={EMISSION_COLOR} radius={[3, 3, 0, 0]}>
                    {rows.map((r) => <Cell key={r.year} fillOpacity={r.estimated ? ESTIMATE_OPACITY : 1} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </Charts>
        </div>
      )}
      {co2Notes(site).map((t) => <p className="small" key={t}>{t}</p>)}
      {site.credit && (
        <p className="small muted">
          Source: <a href={site.url} target="_blank" rel="noreferrer">{site.credit} ↗</a>
        </p>
      )}
    </>
  );
}
