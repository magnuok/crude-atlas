import { CONTACT_EMAIL, feedbackLink } from '../lib/feedback';
import type { LayerState } from '../types';

interface Props {
  basemap: LayerState['basemap'];
  onBasemap: (b: LayerState['basemap']) => void;
  onAboutData: () => void;
  /** start the Tour (phones: the More tab) */
  onTour?: () => void;
  /** open History (phones: the More tab) */
  onHistory?: () => void;
  /** the keyboard shortcuts (desktop) */
  onShortcuts?: () => void;
}

/** Theme, about the data, feedback, legal – the gear menu on desktop, the More tab on phones. */
export default function MoreMenu({ basemap, onBasemap, onAboutData, onTour, onHistory, onShortcuts }: Props) {
  const base = import.meta.env.BASE_URL;
  return (
    <>
      <div className="app-menu-label">Theme</div>
      <div className="seg full" role="group" aria-label="Theme">
        <button className={basemap === 'light' ? 'on' : ''} onClick={() => onBasemap('light')}>Paper (light)</button>
        <button className={basemap === 'dark' ? 'on' : ''} onClick={() => onBasemap('dark')}>Ink (dark)</button>
      </div>
      <div className="app-menu-items">
        {onTour && (
          <button role="menuitem" onClick={onTour}>
            ▶ Tour the largest basins <span aria-hidden>›</span>
          </button>
        )}
        {onHistory && (
          <button role="menuitem" onClick={onHistory}>
            ↺ History, year by year <span aria-hidden>›</span>
          </button>
        )}
        <button role="menuitem" onClick={onAboutData}>
          About the data <span aria-hidden>›</span>
        </button>
        {onShortcuts && (
          <button role="menuitem" onClick={onShortcuts}>
            Keyboard shortcuts <span aria-hidden>?</span>
          </button>
        )}
        <a role="menuitem" href={feedbackLink()} title={`E-mail to ${CONTACT_EMAIL}`}>Send feedback</a>
        <a role="menuitem" href={`${base}privacy.html`} target="_blank" rel="noopener">Privacy policy</a>
        <a role="menuitem" href={`${base}terms.html`} target="_blank" rel="noopener">Terms of use</a>
      </div>
      <p className="small muted app-menu-foot">No account, no cookies, no ads. Your location never leaves your device.</p>
    </>
  );
}
