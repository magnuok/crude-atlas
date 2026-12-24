import type { CSSProperties } from 'react';
import { EMISSION_COLOR, FLARE_COLOR } from '../config/colors';
import { countryName } from '../lib/countryNames';
import { fmt } from '../lib/format';
import { niceName } from '../../shared/names.ts';
import { WORLD_UNTIL, emissionFigure, emittedTile } from '../../shared/emissionsCore.ts';
import { co2Text } from '../../shared/siteEmissionsCore.ts';
import { STORAGE_COLOR, storedText, type StorageSite } from '../../shared/storageCore.ts';
import { ZOOM_RUNGS } from '../map/layers';
import type { ViewSource, ViewStats } from '../types';
import RowButton from './RowButton';

interface Props {
  view: ViewStats | null;
  /** a flaring site, emission source or CO₂ storage site of the list (its position is known, so the map can fly there at once) */
  onPick: (s: ViewSource | StorageSite, kind: 'flare' | 'emission' | 'storage') => void;
  /** whether the three layers are on (they can be switched off in Layers) */
  flaring: boolean;
  emissions: boolean;
  storage: boolean;
  /** the data has reported CO₂ per site (data built before them has estimates alone) */
  hasSites: boolean;
  /** the whole data, latest year (tile index) – the world's figures */
  totals?: { flares: number; emissions: number };
}

const bcm = (mcm: number) => (mcm >= 1000 ? `${fmt(mcm / 1000, 1)} bcm` : `${fmt(mcm, mcm < 10 ? 1 : 0)} million m³`);

/** Emissions lens: gas flared and greenhouse gases emitted in view, largest sources first. */
export default function Emissions({ view, onPick, flaring, emissions, storage, hasSites, totals }: Props) {
  const place = !view ? 'Loading…' : view.zoom < WORLD_UNTIL ? 'The world' : 'In view';
  const figure = (shown: number, total?: number) => emissionFigure({ zoom: view?.zoom ?? 0, focused: !!view?.focus, shown, total });
  const flared = figure(view?.flaredTotal ?? 0, totals?.flares);
  const emitted = figure(view?.emittedTotal ?? 0, totals?.emissions);
  const larger = (scope: string) => (scope === 'larger' ? ', larger sources' : '');
  const stores = storage && view ? view.storage : { sites: [], more: 0, exploring: 0 };
  const list = (items: ViewSource[], kind: 'flare' | 'emission', color: string, unit: (v: number) => string) => {
    const max = items[0]?.value ?? 1;
    return (
      <ol className="rank source-rank" style={{ '--v': kind === 'flare' ? '84px' : items.some((s) => s.estimate) ? '104px' : '52px' } as CSSProperties}>
        {items.map((s) => (
          <li key={s.id} onClick={() => onPick(s, kind)} title={s.country ? countryName(s.country) : undefined}>
            <RowButton className="rank-name">
              <i style={{ background: color }} />
              <span className="rank-text">{niceName(s.name.replace(/^Flaring – /, ''))}</span>
            </RowButton>
            <span className="rank-bar"><span style={{ width: `${(s.value / max) * 100}%`, background: color }} /></span>
            <span className="rank-v">{unit(s.value)}{kind === 'emission' && s.estimate && <span className="muted small"> estimate</span>}</span>
          </li>
        ))}
      </ol>
    );
  };
  return (
    <div className="panel-body explore">
      <div className="kicker">Emissions{view?.focus ? ` · ${view.focus.name} only` : ''}</div>
      <h2>{place}</h2>
      <p className="small muted">
        Gas burnt off at oil fields and plants (flaring, seen by satellite), what platforms, plants and producing basins
        emit, and where CO₂ is stored underground or pumped into oil fields.
      </p>
      {view && (
        <div className="tiles">
          <div className="tile big">
            <div className="tile-v">{flared.value >= 1000 ? fmt(flared.value / 1000, flared.scope === 'world' ? 0 : 1) : fmt(flared.value, 0)}</div>
            <div className="tile-l">{flared.value >= 1000 ? 'bcm' : 'million m³'} gas flared, latest year{flared.value > 0 && larger(flared.scope)}</div>
          </div>
          <div className="tile">
            <div className="tile-v">{emittedTile(emitted.value).v}</div>
            <div className="tile-l">{emittedTile(emitted.value).unit} {view.co2Only && emitted.scope !== 'world' ? 'CO₂' : 'CO₂e'} emitted, latest year{emitted.value > 0 && larger(emitted.scope)}</div>
          </div>
        </div>
      )}
      {view && (flared.scope === 'larger' || emitted.scope === 'larger') && <p className="small muted">Only the larger sources are drawn and counted here; smaller ones come in as you zoom in.</p>}
      {view && flaring && view.flares.length > 0 && (
        <>
          <h3>Largest flaring sites here <span className="muted small">(latest year)</span></h3>
          {list(view.flares, 'flare', FLARE_COLOR, bcm)}
        </>
      )}
      {view && emissions && view.emitters.length > 0 && (
        <>
          <h3>Largest emitters here <span className="muted small">(latest year)</span></h3>
          {list(view.emitters, 'emission', EMISSION_COLOR, co2Text)}
          {hasSites && <p className="small muted">The UK, Norway, Denmark and the Netherlands show CO₂ reported for each site; a few UK plants are partly estimated. The rest of the world is estimates by Climate TRACE that include methane.</p>}
        </>
      )}
      {(stores.sites.length > 0 || stores.exploring > 0) && (
        <>
          <h3>CO₂ storage here</h3>
          {stores.sites.length > 0 && (
            <ol className="rank storage-rank">
              {stores.sites.map((s) => (
                <li key={s.id} onClick={() => onPick(s, 'storage')} title={s.country ? countryName(s.country) : undefined}>
                  <RowButton className="rank-name">
                    <i className={s.stage === 'Oil recovery' ? 'diamond' : undefined} style={s.stage !== 'Permitted' ? { background: STORAGE_COLOR } : { boxShadow: `inset 0 0 0 2px ${STORAGE_COLOR}` }} />
                    <span className="rank-text">{s.name}</span>
                  </RowButton>
                  <span className="small">{s.stage}</span>
                  <span className="rank-v">{storedText(s, true)}</span>
                </li>
              ))}
            </ol>
          )}
          {stores.more > 0 && <p className="small muted">+ {stores.more} more, zoom in to see them</p>}
          {stores.exploring > 0 && (
            <p className="small muted">
              {stores.sites.length > 0 ? '+ ' : ''}{stores.exploring} exploration area{stores.exploring === 1 ? '' : 's'}
              {view && view.zoom < ZOOM_RUNGS.region ? ', drawn as you zoom in' : ''}
            </p>
          )}
        </>
      )}
      {view && !view.flares.length && !view.emitters.length && !stores.sites.length && !stores.exploring && (
        <p className="muted">No flaring, emission sources or CO₂ storage in this part of the map.</p>
      )}
    </div>
  );
}
