import { useState, type ReactNode } from 'react';
import { Term } from './Hint';
import { BASIN_OPACITY, ESTIMATE_OPACITY, REPORTED_OPACITY } from '../map/emissionCircle.ts';
import { EMISSION_COLOR, FACILITY_LABELS, FLARE_COLOR, HC_COLORS, HC_LABELS, PIPE_COLORS, mediumLabel } from '../config/colors';
import { VESSEL_CATEGORIES, VESSEL_LABELS } from '../lib/ais';
import { STORAGE_COLOR } from '../../shared/storageCore.ts';
import { HINTS } from '../lib/glossary.ts';
import { BASIN_UNTIL, basinColor } from '../map/basins';
import { iconDataUrl, PROCESSING_RING } from '../map/icons';
import { CLUSTER_UNTIL, ZOOM_RUNGS, darkMap, glowRamp } from '../map/layers';
import { shipIconUrl } from '../map/vessels';
import { BALANCE_RAMP, VOLUME_RAMP, flowColors } from '../map/world';
import type { LayerState } from '../types';

const KEY = 'ogm.legend';
/** closer in, the glow is too faint to explain */
const GLOW_SEEN_UNTIL = 6;

/** a word of the legend, with its hint when the glossary has one */
const word = (key: string, label: string) => (HINTS[key] ? <Term k={key} side="right">{label}</Term> : label);

interface Props {
  /** what the map draws (resolveLayers) */
  layers: LayerState;
  zoom: number | null;
  /** basins at world zoom instead of single fields (overview on) */
  overview: boolean;
  /** the timeline replaces the present-day layers with its own bubbles */
  history: boolean;
  /** a company in focus: the fill shows its share, not the output */
  company: boolean;
}

/** "Legend" on the map: only what is drawn now – it follows the lens, extra layers and the zoom. */
export default function MapLegend({ layers, zoom, overview, history, company }: Props) {
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(KEY) === 'open'; } catch { return false; }
  });
  const toggle = () => {
    setOpen(!open);
    try { localStorage.setItem(KEY, open ? 'closed' : 'open'); } catch { /* ignore */ }
  };
  const z = zoom ?? 0;
  const v = layers.visible;
  const world = layers.mode !== 'regions' && !history;
  const regions = layers.mode !== 'world';
  const basins = overview && z < BASIN_UNTIL;
  const dark = darkMap(layers);
  const groups: { key: string; title: string; body: ReactNode }[] = [];

  if (regions && basins) {
    groups.push({ key: 'basins', title: 'Basins', body: <span><i className="dot-ring" style={{ background: basinColor(dark) }} />Producing basin · bigger circle = more output</span> });
    if (v.facilities) {
      groups.push({
        key: 'terminals',
        title: 'Exports',
        body: (
          <>
            <span className="legend-icon"><img src={iconDataUrl('terminal')} alt="" />Oil export terminal</span>
            <span className="legend-icon"><img src={iconDataUrl('lng')} alt="" />{word('facility-lng', 'LNG export plant')}</span>
          </>
        ),
      });
    }
  }
  if (regions && v.fields && (!overview || z >= ZOOM_RUNGS.region)) {
    groups.push({
      key: 'fields',
      title: 'Fields',
      body:
        layers.fieldColor === 'faint' ? (
          <span><i style={{ background: '#94a3b8', opacity: 0.5 }} />Oil &amp; gas field (background)</span>
        ) : (
          <>
            {Object.entries(HC_COLORS).map(([k, c]) => <span key={k}><i style={{ background: c }} />{word(k.endsWith('/CONDENSATE') ? 'condensate' : '', HC_LABELS[k])}</span>)}
            {v.discoveries && <span><i className="dashed" />Discovery – not yet developed</span>}
            {v.bubbles && !history && (
              <>
                {!company && layers.fieldColor === 'hc' && z >= CLUSTER_UNTIL && <span><i className="prod-ramp" />Production · stronger fill = more</span>}
                <span><i className="dot-ring" />Production · bigger circle = more output</span>
              </>
            )}
          </>
        ),
    });
  }
  // the glow fades from zoom 4.5 and is gone at 7; with a company in focus it is only a grey background
  if (regions && v.density && !history && !company && z < GLOW_SEEN_UNTIL) {
    groups.push({
      key: 'glow',
      title: 'Glow',
      body: (
        <div className="ramp-wrap">
          <div className="ramp" style={{ background: `linear-gradient(90deg, ${glowRamp(dark).map(([at, c]) => `${c} ${at * 100}%`).join(', ')})` }} />
          <div className="ramp-labels small muted"><span>less oil &amp; gas</span><span>more oil &amp; gas</span></div>
          <div className="small muted">Faint where there are facilities but little production</div>
        </div>
      ),
    });
  }
  if (regions && v.facilities && z >= ZOOM_RUNGS.near) {
    groups.push({
      key: 'facilities',
      title: 'Facilities',
      body: (
        <>
          {Object.entries(FACILITY_LABELS)
            .filter(([k]) => k !== 'other' && (k !== 'subsea' || z >= ZOOM_RUNGS.closest))
            .map(([k, label]) => <span key={k} className="legend-icon"><img src={iconDataUrl(k)} alt="" />{word(`facility-${k}`, label)}</span>)}
          <span className="legend-icon"><i className="ring" style={{ borderColor: PROCESSING_RING }} />Gold ring = {word('processing', 'processing')}</span>
        </>
      ),
    });
  }
  if (regions && v.pipelines && z >= ZOOM_RUNGS.region) {
    groups.push({ key: 'pipelines', title: 'Pipelines', body: Object.entries(PIPE_COLORS).map(([k, c]) => <span key={k}><i className="line" style={{ background: c }} />{word(k === 'Condensate' ? 'condensate' : '', mediumLabel(k))}</span>) });
  }
  if (regions && v.wellbores && z >= ZOOM_RUNGS.closest) {
    groups.push({ key: 'wells', title: 'Wells', body: <span><i style={{ background: HC_COLORS.OIL, borderRadius: '50%' }} />Wellbore · colour = what it found (grey: dry)</span> });
  }
  if (regions && v.licences && z >= ZOOM_RUNGS.closest) {
    groups.push({ key: 'licences', title: 'Licences', body: <span><i style={{ background: '#60a5fa', opacity: 0.4 }} />Production licence · grey lines: quadrants/blocks</span> });
  }
  if (regions && !history && v.flaring) {
    groups.push({ key: 'flaring', title: 'Gas flaring', body: <span><i style={{ background: FLARE_COLOR, opacity: 0.7, borderRadius: '50%' }} />Gas flared, latest year · bigger circle = more gas</span> });
  }
  if (regions && !history && v.emissions) {
    groups.push({
      key: 'emissions',
      title: 'Emissions',
      body: (
        <>
          <span><i style={{ background: EMISSION_COLOR, opacity: REPORTED_OPACITY, borderRadius: '50%' }} />Reported CO₂ · bigger circle = more</span>
          <span><i style={{ background: EMISSION_COLOR, opacity: ESTIMATE_OPACITY, borderRadius: '50%' }} />Refinery or plant, estimate</span>
          <span><i style={{ background: EMISSION_COLOR, opacity: BASIN_OPACITY, borderRadius: '50%', boxShadow: `0 0 0 1px ${EMISSION_COLOR}` }} />Whole basin, estimate</span>
        </>
      ),
    });
  }
  if (regions && !history && v.storage) {
    const near = z >= ZOOM_RUNGS.region;
    groups.push({
      key: 'storage',
      title: 'CO₂ storage',
      body: (
        <>
          <span><i style={{ background: STORAGE_COLOR, borderRadius: '50%' }} />Storing CO₂ now</span>
          <span><i className="diamond" style={{ background: STORAGE_COLOR }} />Pumped into oil fields</span>
          <span><i style={{ boxShadow: `inset 0 0 0 2.5px ${STORAGE_COLOR}`, borderRadius: '50%' }} />Permitted</span>
          {near && <span><i className="dashed" style={{ borderColor: STORAGE_COLOR }} />Exploring</span>}
          {near && !v.pipelines && <span><i className="line" style={{ background: STORAGE_COLOR }} />CO₂ pipeline</span>}
        </>
      ),
    });
  }
  if (world && layers.world.countries) {
    const balance = layers.world.metric === 'balance';
    groups.push({
      key: 'countries',
      title: balance ? 'Net balance' : layers.world.metric === 'production' ? 'Production' : 'Consumption',
      body: (
        <div className="ramp-wrap">
          <div className="ramp" style={{ background: `linear-gradient(90deg, ${(balance ? BALANCE_RAMP : VOLUME_RAMP).map(([, c]) => c).join(',')})` }} />
          <div className="ramp-labels small muted">
            {balance ? <><span>net importer</span><span>net exporter</span></> : <><span>0</span><span>1,700 Mtoe a year</span></>}
          </div>
        </div>
      ),
    });
  }
  if (world && layers.world.flows) {
    groups.push({
      key: 'flows',
      title: 'Trade flows',
      body: (
        <>
          <span><i className="line" style={{ background: flowColors(darkMap(layers)).oil }} />Oil</span>
          <span><i className="line" style={{ background: flowColors(darkMap(layers)).gas }} />Gas</span>
          <span className="muted">width = volume, exporter → importer</span>
        </>
      ),
    });
  }
  if (layers.tankers.on && !history && (!(overview || layers.world.flows) || z >= BASIN_UNTIL)) {
    groups.push({
      key: 'ships',
      title: 'Ships',
      body: VESSEL_CATEGORIES.filter((c) => layers.tankers.cats[c]).map((c) => (
        <span key={c} className="legend-icon"><img className="legend-ship" src={shipIconUrl(c)} alt="" />{VESSEL_LABELS[c]}</span>
      )),
    });
  }
  if (!groups.length) return null;

  return (
    <div className={`map-legend${open ? ' open' : ''}`}>
      <button className="map-legend-toggle" onClick={toggle} aria-expanded={open}>
        Legend <span aria-hidden>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="map-legend-body">
          {groups.map((g) => (
            <div key={g.key} className="map-legend-group">
              <div className="map-legend-title">{g.title}</div>
              <div className="legend">{g.body}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
