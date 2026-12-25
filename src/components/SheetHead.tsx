import type { ReactNode } from 'react';
import type { Snap } from '../lib/sheet';

interface Props {
  snap: Snap;
  /** drag anywhere on the head, tap the handle (useSheet) */
  headProps: React.HTMLAttributes<HTMLDivElement>;
  onToggle: () => void;
  onClose: () => void;
  /** the object that is open: named in the lowered sheet, where its fact box is out of sight */
  open: { name: string; sub: string } | null;
  /** the tabs */
  children: ReactNode;
}

/** Phones: the head of the bottom sheet – handle, tabs, and what is open while the sheet is down. All of it drags the sheet. */
export default function SheetHead({ snap, headProps, onToggle, onClose, open, children }: Props) {
  return (
    <div className="sheet-head" {...headProps}>
      <button className="sheet-handle" data-sheet-toggle onClick={onToggle} aria-expanded={snap !== 'peek'} aria-label={snap === 'half' ? 'Close panel' : snap === 'full' ? 'Make panel smaller' : 'Open panel'}>
        <span />
      </button>
      {snap === 'full' && <button className="panel-close sheet-close" onClick={onClose} aria-label="Close panel">✕</button>}
      {snap === 'peek' && open && (
        <button className="peek-line" onClick={onToggle} aria-label={`Open ${open.name}`}>
          <b>{open.name}</b>
          <span className="muted">{open.sub}</span>
        </button>
      )}
      {children}
    </div>
  );
}
