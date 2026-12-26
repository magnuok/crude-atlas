import ListHead from './ListHead';
import { changeSince, groupMine, type SavedItem, type SavedKind } from '../lib/mineCore.ts';
import { ago, ladenState, underway, type Vessel } from '../lib/ais';
import { fmt, msm3ToKboed } from '../lib/format';
import { oeText } from '../../shared/placeCore.ts';
import ByInput from './ByInput';

const GROUP_TITLE: Record<SavedKind, string> = {
  feature: 'Fields & infrastructure',
  company: 'Companies',
  country: 'Countries',
  vessel: 'Tankers',
  place: 'Places',
};

export interface MineLive {
  /** a field's production in the last 12 months (MSm³/yr), when the field index is loaded */
  fieldOe12: (id: string) => number | undefined;
  /** a company's equity production (MSm³/yr), when the company data is loaded */
  companyEquity: (id: string) => number | undefined;
  /** a tanker in the latest AIS update; null while the update is loading */
  vessel: (mmsi: number) => Vessel | undefined | null;
}

const kboed = (msm3: number) => oeText(msm3ToKboed(msm3, 365));

/** "▲ 4 % since saved" – only for a change of at least 1 %. */
function Change({ then, now }: { then?: number; now?: number }) {
  const c = changeSince(then, now);
  if (c == null || Math.abs(c) < 0.01) return null;
  return <span className={`mine-change ${c > 0 ? 'up' : 'down'}`}>{c > 0 ? '▲' : '▼'} {fmt(Math.abs(c) * 100, 0)} % since saved</span>;
}

function Figure({ item, live }: { item: SavedItem; live: MineLive }) {
  if (item.kind === 'feature' && item.fk === 'field') {
    const now = live.fieldOe12(item.id);
    if (now == null) return null;
    return <span className="mine-figure"><b>{now > 0 ? kboed(now) : 'Not producing'}</b><Change then={item.snap} now={now} /></span>;
  }
  if (item.kind === 'company') {
    const now = live.companyEquity(item.id);
    if (now == null) return null;
    return <span className="mine-figure"><b>{kboed(now)}</b><Change then={item.snap} now={now} /></span>;
  }
  if (item.kind === 'vessel') {
    const v = live.vessel(Number(item.id));
    if (v === null) return <span className="mine-figure muted small">Loading AIS…</span>;
    if (!v) return <span className="mine-figure muted small">Not in the latest AIS update</span>;
    const laden = ladenState(v);
    return (
      <span className="mine-figure">
        <b>{underway(v) ? `Underway${v.dest ? ` → ${v.dest}` : ''}` : v.at ? `At ${v.at.n}` : 'Moored or at anchor'}</b>
        <span className="muted small">{laden ? `${laden === 'laden' ? 'Laden' : 'In ballast'} · ` : ''}{ago(v.ts)}</span>
      </span>
    );
  }
  return null;
}

/** Saved: what the user keeps, grouped, with live figures where there are any. */
export default function Mine({ items, live, onOpen, onRemove }: { items: SavedItem[]; live: MineLive; onOpen: (item: SavedItem) => void; onRemove: (item: SavedItem) => void }) {
  if (!items.length) {
    return (
      <div className="panel-body mine">
        <div className="mine-empty">
          <div className="mine-empty-star" aria-hidden>☆</div>
          <p><b>Nothing saved yet</b></p>
          <p className="muted small">
            <ByInput mouse="Click" touch="Tap" /> ☆ on a field, platform, company, country or tanker to keep it here, with its latest production or position.{' '}
            <ByInput mouse="Right-click the map" touch="Press and hold the map" /> to save a spot.
          </p>
          <p className="muted small">Saved on this device only – no account needed.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="panel-body mine">
      {groupMine(items).map((g) => (
        <section key={g.kind}>
          <ListHead title={GROUP_TITLE[g.kind]} note={g.items.length} />
          <ul className="list whole mine-list">
            {g.items.map((item) => (
              <li key={`${item.kind}:${item.id}`}>
                <button className="mine-open" onClick={() => onOpen(item)}>
                  <span className="rank-two">
                    <span className="rank-text">{item.name}</span>
                    {item.sub && <span className="rank-sub muted small">{item.sub}</span>}
                  </span>
                  <Figure item={item} live={live} />
                </button>
                <button className="mine-remove" onClick={() => onRemove(item)} aria-label={`Remove ${item.name} from Saved`} title="Remove from Saved">✕</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="muted small">Saved on this device only. Production is the last 12 months, or the latest estimate where none is reported; changes are since you saved it.</p>
    </div>
  );
}

/** "Saved · Near me" at the top of the Saved tab. */
export function MineSwitch({ view, onSaved, onNear, count }: { view: 'mine' | 'nearby'; onSaved: () => void; onNear: () => void; count: number }) {
  return (
    <div className="mine-switch">
      <div className="seg full" role="tablist" aria-label="Saved and near me">
        <button role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={onSaved}>★ Saved{count ? ` ${count}` : ''}</button>
        <button role="tab" aria-selected={view === 'nearby'} className={view === 'nearby' ? 'on' : ''} onClick={onNear}>⦿ Near me</button>
      </div>
    </div>
  );
}

