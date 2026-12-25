import Modal from './Modal';
import { SHORTCUTS } from '../lib/shortcutsCore.ts';

/** The keyboard shortcuts (?), also linked from Settings. */
export default function Shortcuts({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ...SHORTCUTS.map((s) => [s.keys, s.label] as [string, string]),
    ['Esc', 'Close, end the tour · Countries & trade: one step up'],
    ['← →', 'History: a year back or on (Shift: ten) · Tour: previous / next basin'],
    ['Space', 'History or Tour: play / pause'],
  ];
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <table className="shortcuts">
        <tbody>
          {rows.map(([k, label]) => (
            <tr key={k}>
              <td><kbd>{k}</kbd></td>
              <td>{label}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Right-click the map for what is near that spot, or to save or share it.</p>
    </Modal>
  );
}
