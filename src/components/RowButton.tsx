import type { ReactNode } from 'react';

/**
 * The name in a clickable row: a real button, so the row can be reached with Tab and opened with Enter or Space. The
 * row itself keeps the click handler – the button's click bubbles up to it, and the whole row stays a target.
 */
export default function RowButton({ className = '', children }: { className?: string; children: ReactNode }) {
  return <button type="button" className={`row-btn ${className}`}>{children}</button>;
}
