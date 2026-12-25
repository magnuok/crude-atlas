import type { ReactNode } from 'react';

/**
 * The heading of a list (class `list` in styles.css): what it holds, in brackets the unit, period or number of rows that
 * the rows do not say themselves, and beside it the way to all of them.
 */
export default function ListHead({ title, note, action, onAction, as: H = 'h3' }: { title: ReactNode; note?: ReactNode; action?: string; onAction?: () => void; as?: 'h2' | 'h3' }) {
  return (
    <header className="list-head">
      <H>{title}{note != null && <> <span className="muted small">({note})</span></>}</H>
      {action && onAction && <button type="button" className="link-btn more-link" onClick={onAction}>{action}</button>}
    </header>
  );
}
