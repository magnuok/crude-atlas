/** ☆ / ★: keep something in Mine. */
export default function StarButton({ saved, onToggle, what }: { saved: boolean; onToggle: () => void; what: string }) {
  return (
    <button
      className={`star-btn${saved ? ' on' : ''}`}
      onClick={onToggle}
      aria-pressed={saved}
      title={saved ? 'Remove from Mine' : 'Save to Mine'}
      aria-label={saved ? `Remove this ${what} from Mine` : `Save this ${what} to Mine`}
    >
      {saved ? '★' : '☆'}
      <span>{saved ? 'Saved' : 'Save'}</span>
    </button>
  );
}
