import { niceName } from '../../shared/names.ts';
import { HC_COLORS, HC_FALLBACK } from '../config/colors';
import { fmt, msm3ToKboed } from '../lib/format';
import type { Summary } from '../types';
import ProductionChart from './ProductionChart';
import ListHead from './ListHead';
import RowButton from './RowButton';
import BackRow from './BackRow';
import Tile from './Tile';
import { oeNumber, oeText } from '../../shared/placeCore.ts';

/** Statistics of one data region (summary.json): production, history, largest fields. Opened from the place summary in Explore. */
interface Props {
  summary: Summary | null;
  onPick: (id: string) => void;
  onBack?: () => void;
  /** what "←" returns to (the place) */
  backLabel?: string;
  onShowOnMap?: () => void;
}

export default function Overview({ summary, onPick, onBack, backLabel = 'Explore', onShowOnMap }: Props) {
  if (!summary) return <div className="panel-body muted">Loading…</div>;
  const l = summary.last12;
  const kboed = msm3ToKboed(l.oe, 365);
  const liquids = l.oil + l.cond + l.ngl;
  const max = summary.topFields[0]?.oe12 ?? 1;

  return (
    <div className="panel-body">
      {onBack && <BackRow label={backLabel} onBack={onBack} />}
      <div className="kicker">Official statistics</div>
      <h2>{summary.name}</h2>
      <p className="muted small">
        Production last 12 months up to <b>{summary.productionCutoff}</b>
        {onShowOnMap && <> · <button className="link-btn inline" onClick={onShowOnMap}>Show on map</button></>}
      </p>

      <div className="tiles">
        <Tile big text={oeText(kboed)} label="oil and gas" />
        <Tile text={`${fmt(liquids, 1)} MSm³`} label="liquids" color={HC_COLORS.OIL} />
        <Tile text={`${fmt(l.gas, 1)} GSm³`} label="gas" color={HC_COLORS.GAS} />
      </div>

      <div className="split-bar" title="Share of oil-equivalent production">
        <div style={{ flex: liquids, background: HC_COLORS.OIL }} />
        <div style={{ flex: l.gas, background: HC_COLORS.GAS }} />
      </div>
      <div className="split-legend small muted">
        <span>Liquids {fmt((liquids / l.oe) * 100, 0)} %</span>
        <span>Gas {fmt((l.gas / l.oe) * 100, 0)} %</span>
      </div>

      {summary.yearly.length > 1 ? (
        <>
          <h3>Historical production</h3>
          <ProductionChart yearlyRows={summary.yearly.map((y) => ({ ...y, t: String(y.y) }))} height={180} />
        </>
      ) : null}

      <ListHead title="Largest producers" note="last 12 months, kboe/d" />
      <ol className="list bars">
        {summary.topFields.map((f) => (
          <li key={f.id} onClick={() => onPick(f.id)}>
            <RowButton className="rank-name">
              <i style={{ background: HC_COLORS[f.hc] ?? HC_FALLBACK }} />
              <span className="rank-text">{niceName(f.name)}</span>
            </RowButton>
            <span className="rank-bar">
              <span style={{ width: `${(f.oe12 / max) * 100}%`, background: HC_COLORS[f.hc] ?? HC_FALLBACK }} />
            </span>
            <span className="rank-v">{oeNumber(msm3ToKboed(f.oe12, 365))}</span>
          </li>
        ))}
      </ol>

      <div className="stats small">
        <div><b>{summary.counts.producingFields}</b> producing fields of {summary.counts.fields}</div>
        <div><b>{fmt(summary.counts.activeFacilities, 0)}</b> active facilities</div>
        {summary.counts.discoveries ? <div><b>{summary.counts.discoveries}</b> discoveries</div> : null}
        {summary.counts.wellbores ? <div><b>{fmt(summary.counts.wellbores, 0)}</b> wellbores</div> : null}
        {summary.counts.pipelines ? <div><b>{fmt(summary.counts.pipelines, 0)}</b> pipelines</div> : null}
      </div>
      {summary.note ? <p className="muted small">{summary.note}</p> : null}

      <p className="source small muted">
        Source: {summary.source}. Licence {summary.licence}. Snapshot {summary.fetchedAt.slice(0, 10)}.
      </p>
    </div>
  );
}
