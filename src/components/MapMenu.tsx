import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clampMenu, formatLatLon } from '../lib/mapMenuCore.mjs';
import { compass, findNearby, formatKm, type NearbyItem } from '../lib/nearby';

export interface MenuPoint { lon: number; lat: number; x: number; y: number }

interface Props {
  at: MenuPoint;
  /** the spot is saved in Mine */
  saved: boolean;
  onSave: () => void;
  onPick: (item: NearbyItem) => void;
  onClose: () => void;
}

/** Right-click / long press on the map: where this is, what is nearest, save or share the spot. */
export default function MapMenu({ at, saved, onSave, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: at.x, top: at.y });
  const [near, setNear] = useState<NearbyItem[] | null>(null);
  const [copied, setCopied] = useState<'coords' | 'link' | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setPos(clampMenu(at.x, at.y, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight));
  }, [at, near]);

  useEffect(() => {
    let live = true;
    setNear(null);
    findNearby({ lon: at.lon, lat: at.lat }, 50, 5)
      .then((r) => { if (live) setNear(r.items.slice(0, 5)); })
      .catch(() => { if (live) setNear([]); });
    return () => { live = false; };
  }, [at.lon, at.lat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    window.addEventListener('keydown', onKey);
    // the press that opened the menu has already happened: listen from the next one
    const t = window.setTimeout(() => window.addEventListener('pointerdown', onDown), 0);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const copy = (text: string, what: 'coords' | 'link') => {
    navigator.clipboard?.writeText(text).then(() => setCopied(what)).catch(() => undefined);
  };
  const coords = formatLatLon(at.lat, at.lon);
  const link = `${location.origin}${location.pathname}#map=9/${at.lat.toFixed(4)}/${at.lon.toFixed(4)}`;

  return (
    <div className="map-menu" ref={ref} style={pos} role="menu" aria-label="This spot on the map">
      <div className="map-menu-coords">
        <span>{coords}</span>
        <button className="link-btn small" onClick={() => copy(`${at.lat.toFixed(5)}, ${at.lon.toFixed(5)}`, 'coords')}>{copied === 'coords' ? 'Copied' : 'Copy'}</button>
      </div>
      <div className="map-menu-label">Nearest here</div>
      {near == null ? (
        <div className="map-menu-note muted small">Looking…</div>
      ) : near.length === 0 ? (
        <div className="map-menu-note muted small">No fields, platforms or pipelines within 50 km.</div>
      ) : (
        <ul className="map-menu-near">
          {near.map((i) => (
            <li key={i.id}>
              <button role="menuitem" onClick={() => onPick(i)}>
                <span className="map-menu-name"><b>{i.name}</b><span className="muted small">{i.detail}</span></span>
                <span className="muted small">{i.inside ? 'here' : `${formatKm(i.km)}${i.bearing != null ? ` ${compass(i.bearing)}` : ''}`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="map-menu-actions">
        <button role="menuitem" onClick={onSave}>{saved ? '★ Saved in Mine' : '☆ Save this spot'}</button>
        <button role="menuitem" onClick={() => copy(link, 'link')}>{copied === 'link' ? 'Link copied' : '🔗 Copy link to this spot'}</button>
      </div>
    </div>
  );
}
