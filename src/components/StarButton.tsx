/** ☆ / ★: keep something under Saved. */
export default function StarButton({ saved, onToggle, what }: { saved: boolean; onToggle: () => void; what: string }) {
  return (
    <button
      className={`btn star-btn${saved ? ' on' : ''}`}
      onClick={onToggle}
      aria-pressed={saved}
      title={saved ? 'Remove from Saved' : 'Save'}
      aria-label={saved ? `Remove this ${what} from Saved` : `Save this ${what}`}
    >
      {saved ? '★' : '☆'}
      <span>{saved ? 'Saved' : 'Save'}</span>
    </button>
  );
}
