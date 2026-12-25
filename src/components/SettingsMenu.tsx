import { useEffect } from 'react';
import MoreMenu from './MoreMenu';
import type { LayerState } from '../types';

interface Props {
  basemap: LayerState['basemap'];
  onBasemap: (b: LayerState['basemap']) => void;
  onAboutData: () => void;
  onClose: () => void;
  onGuide: () => void;
  onShortcuts?: () => void;
}

/**
 * The app menu (gear in the desktop rail): a small card over the map – theme, feedback, about the data, legal.
 * It leaves the side panel as it is. Phones show the same in the More tab.
 */
export default function SettingsMenu({ basemap, onBasemap, onAboutData, onClose, onGuide, onShortcuts }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div className="menu-backdrop" onMouseDown={onClose} />
      <div className="app-menu" role="menu" aria-label="Settings">
        <MoreMenu basemap={basemap} onBasemap={onBasemap} onAboutData={() => { onClose(); onAboutData(); }} onGuide={() => { onClose(); onGuide(); }} onShortcuts={onShortcuts ? () => { onClose(); onShortcuts(); } : undefined} />
      </div>
    </>
  );
}
