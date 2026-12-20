import { useEffect, useState } from 'react';
import { statusParts } from '../lib/statusCore.mjs';

interface Props {
  producing: number;
  kboed: number;
  /** tankers on the map, when the Tankers layer is on and loaded */
  tankers?: number | null;
  /** when the AIS file was made */
  aisAt?: string | null;
  onOpen: () => void;
  /** phones: the short line above the sheet */
  compact?: boolean;
}

/** One line at the foot of the map: what is in view, and how fresh the live data is. A click opens Explore for the map area. */
export default function StatusLine({ producing, kboed, tankers, aisAt, onOpen, compact = false }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(t);
  }, []);
  const parts = statusParts({ producing, kboed, tankers, aisAt, now, compact });
  return (
    <button className="status-line" onClick={onOpen} title="Explore the map area">
      {aisAt && <i className="status-live" aria-hidden />}
      {parts.join(' · ')}
    </button>
  );
}
