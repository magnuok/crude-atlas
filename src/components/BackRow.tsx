import type { ReactNode } from 'react';

/** The way back at the top of a page, with Save and Share beside it. It stays in view while the page scrolls. */
export default function BackRow({ label, onBack, children }: { label: string; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="detail-head">
      <button className="back" onClick={onBack} aria-label={`Back to ${label}`}>← {label}</button>
      {children}
    </div>
  );
}
