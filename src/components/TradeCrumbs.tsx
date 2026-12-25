import { tradeCrumbs, type TradeRegionId } from '../lib/tradeCore.ts';

interface Props {
  /** the country open; null: a region */
  country: { code: string; name: string } | null;
  region: TradeRegionId | null;
  onRegion: () => void;
  onWorld: () => void;
}

/** What is open in Countries & trade, on the map: World › Europe › Norway, and ✕ back to the world. */
export default function TradeCrumbs({ country, region, onRegion, onWorld }: Props) {
  return (
    <nav className="focus-chip trade-crumbs" aria-label="Open in Countries & trade">
      {tradeCrumbs(country, region).map((c) => (c.to ? (
        <span key={c.to} className={`crumb crumb-${c.to}`}>
          <button className="chip-link" onClick={c.to === 'world' ? onWorld : onRegion}>{c.name}</button>
          <span className="muted" aria-hidden>›</span>
        </span>
      ) : <b key="here" className="chip-name" aria-current="page">{c.name}</b>))}
      <button onClick={onWorld} aria-label="Back to the whole world" title="Back to the whole world">✕</button>
    </nav>
  );
}
