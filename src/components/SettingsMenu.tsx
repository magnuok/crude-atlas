import { useEffect } from 'react';
import { CONTACT_EMAIL, feedbackLink } from '../lib/feedback';
import type { LayerState } from '../types';

interface Props {
  basemap: LayerState['basemap'];
  onBasemap: (b: LayerState['basemap']) => void;
  onAboutData: () => void;
  onClose: () => void;
}

/**
 * The app menu (gear in the rail, ☰ in the phone's search bar): a small card over the map – theme, feedback,
 * about the data, legal. It leaves the side panel as it is.
 */
export default function SettingsMenu({ basemap, onBasemap, onAboutData, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const base = import.meta.env.BASE_URL;
  return (
    <>
      <div className="menu-backdrop" onMouseDown={onClose} />
      <div className="app-menu" role="menu" aria-label="Settings">
        <div className="app-menu-label">Theme</div>
        <div className="seg full" role="group" aria-label="Theme">
          <button className={basemap === 'light' ? 'on' : ''} onClick={() => onBasemap('light')}>Paper (light)</button>
          <button className={basemap === 'dark' ? 'on' : ''} onClick={() => onBasemap('dark')}>Ink (dark)</button>
        </div>
        <div className="app-menu-items">
          <button role="menuitem" onClick={() => { onClose(); onAboutData(); }}>
            About the data <span aria-hidden>›</span>
          </button>
          <a role="menuitem" href={feedbackLink()} title={`E-mail to ${CONTACT_EMAIL}`}>Send feedback</a>
          <a role="menuitem" href={`${base}privacy.html`} target="_blank" rel="noopener">Privacy policy</a>
          <a role="menuitem" href={`${base}terms.html`} target="_blank" rel="noopener">Terms of use</a>
        </div>
        <p className="small muted app-menu-foot">No account, no cookies, no ads. Your location never leaves your device.</p>
      </div>
    </>
  );
}
