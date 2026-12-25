import type { CountryOption } from '../lib/countryNames';
import { countryName } from '../lib/countryNames';
import type { BasinsFile } from '../map/basins';
import type { Place } from '../../shared/placeCore.ts';

interface Props {
  place: Place;
  /** "Norway", "Map area · Norway, United Kingdom +1" */
  label: string;
  /** what the numbers rest on ("Reported data: Sodir") – empty until the data is in */
  basis: string;
  countries: CountryOption[];
  basins: BasinsFile | null;
  onPlace: (where: string) => void;
  /** frame the place on the map (not for the world) */
  onShow?: () => void;
  /** the ⓘ: about the data, or (Explore's start page on a phone) what the figures below rest on */
  onAbout: () => void;
  /** the ⓘ opens and closes the note on the figures: whether it is open. Undefined when it opens About data. */
  figuresOpen?: boolean;
  /** the map has moved since the map area was taken */
  moved: boolean;
  onUseArea: () => void;
}

/**
 * The panel's place, at the top of every page that depends on it: what the numbers are about and what they
 * rest on. The name opens a native picker (whole world, the map area, countries, basins).
 */
export default function PlaceBar({ place, label, basis, countries, basins, onPlace, onShow, onAbout, figuresOpen, moved, onUseArea }: Props) {
  const w = place.where;
  return (
    <div className="place-bar">
      <div className="place-bar-row">
        <label className="place-pick" title="Change the place the panel is about">
          <span aria-hidden>📍</span>
          <span className="place-pick-name">{label}</span>
          <span className="place-pick-caret" aria-hidden>▾</span>
          <select aria-label="Place" value={w} onChange={(e) => onPlace(e.target.value)}>
            <option value="world">Whole world</option>
            <option value="view">Map area (what the map shows now)</option>
            <optgroup label="Countries">
              {countries.filter((c) => c.oe12 > 0).map((c) => <option key={c.code} value={`c:${c.code}`}>{c.name}</option>)}
              {w.startsWith('c:') && !countries.some((c) => `c:${c.code}` === w) && <option value={w}>{countryName(w.slice(2))}</option>}
            </optgroup>
            <optgroup label="Basins">
              {(basins?.basins ?? []).map((b) => <option key={b.id} value={`b:${b.id}`}>{b.name}</option>)}
            </optgroup>
          </select>
        </label>
        {onShow && <button className="link-btn small place-show" onClick={onShow}>Show on map</button>}
      </div>
      {basis && (
        <div className="place-basis small muted">
          {basis}{' '}
          <button className="info-btn" onClick={onAbout} aria-expanded={figuresOpen} aria-label={figuresOpen === undefined ? 'About the data' : 'About these figures'} title={figuresOpen === undefined ? 'About the data' : 'About these figures'}>ⓘ</button>
        </div>
      )}
      {moved && <button className="btn small update-area" onClick={onUseArea}>↻ Use current map area</button>}
    </div>
  );
}
