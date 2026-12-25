/** ⤢ / ⤡ */
export function FullIcon({ out = false }: { out?: boolean }) {
  return (
    <svg className="full-icon" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {out ? <path d="M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5" /> : <path d="M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5" />}
    </svg>
  );
}

/** Opens what the panel shows as a full page over the map, and closes it again. */
export default function FullButton({ full, onToggle }: { full: boolean; onToggle: () => void }) {
  return (
    <button className={`btn star-btn full-btn${full ? ' on' : ''}`} onClick={onToggle} aria-pressed={full} title={full ? 'Back to the map (Esc)' : 'Open as a full page (F)'}>
      <FullIcon out={full} />
      <span>{full ? 'Show map' : 'Full page'}</span>
    </button>
  );
}
