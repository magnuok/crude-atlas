import { hint } from '../lib/glossary.ts';
import type { WorldLayers, WorldMetric } from '../types';
import { BALANCE_RAMP, VOLUME_RAMP, flowColors } from '../map/world';

const METRICS: { id: WorldMetric; label: string }[] = [
  { id: 'balance', label: 'Net balance' },
  { id: 'production', label: 'Production' },
  { id: 'consumption', label: 'Consumption' },
];
interface Props {
  world: WorldLayers;
  onChange: (patch: Partial<WorldLayers>) => void;
  onShowWorld?: () => void;
  /** the map is dark: its flow colours */
  dark: boolean;
}

/** Toggles + legend for the global country choropleth and the animated trade flows. */
export default function WorldControls({ world, onChange, onShowWorld, dark }: Props) {
  return (
    <div className="world-controls">
      <label className="switch-row" {...hint('layer-countries')}>
        <input type="checkbox" checked={world.countries} onChange={() => onChange({ countries: !world.countries })} />
        <span className="switch" />
        <span>Producers &amp; consumers</span>
        <span className="muted small"> countries</span>
      </label>
      <label className="switch-row" {...hint('layer-flows')}>
        <input type="checkbox" checked={world.flows} onChange={() => onChange({ flows: !world.flows })} />
        <span className="switch" />
        <span>Trade flows</span>
        <span className="muted small"> animated, exporter → importer</span>
      </label>
      {world.countries && (
        <div className="seg full" role="group" aria-label="Country colour">
          {METRICS.map((m) => (
            <button key={m.id} className={world.metric === m.id ? 'on' : ''} onClick={() => onChange({ metric: m.id })}>{m.label}</button>
          ))}
        </div>
      )}
      {world.countries && (
        <div className="legend">
          <div className="ramp-wrap">
            <div className="ramp" style={{ background: `linear-gradient(90deg, ${(world.metric === 'balance' ? BALANCE_RAMP : VOLUME_RAMP).map(([, c]) => c).join(',')})` }} />
            <div className="ramp-labels small muted">
              {world.metric === 'balance' ? (
                <><span>net importer</span><span>0</span><span>net exporter</span></>
              ) : (
                <><span>0</span><span>1,700</span></>
              )}
            </div>
            <div className="small muted">{world.metric === 'balance' ? 'Production − consumption, ±340 Mtoe a year' : `${world.metric === 'production' ? 'Production' : 'Consumption'}, Mtoe a year`}</div>
          </div>
        </div>
      )}
      {world.flows && (
          <div className="legend">
            <span><i className="line" style={{ background: flowColors(dark).oil }} />Oil (crude + products)</span>
            <span><i className="line" style={{ background: flowColors(dark).gas }} />Gas (pipeline + LNG)</span>
            <span className="muted">Width = volume · from exporter to importer · trade inside a region is the figure at its circle</span>
          </div>
      )}
      {onShowWorld && (world.countries || world.flows) && (
        <button className="link-btn small show-all" onClick={onShowWorld}>Zoom to world</button>
      )}
    </div>
  );
}
