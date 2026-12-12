import DataAdmin from './DataAdmin';
import { CONTACT_EMAIL, feedbackLink } from '../lib/feedback';
import type { LayerState } from '../types';

interface Props {
  basemap: LayerState['basemap'];
  onBasemap: (b: LayerState['basemap']) => void;
  onBack: () => void;
  backLabel: string;
  onDataRefreshed: (sources: string[]) => void;
}

/** Settings: appearance, and the data snapshots (status + refresh) that used to be a tab of their own. */
export default function Settings({ basemap, onBasemap, onBack, backLabel, onDataRefreshed }: Props) {
  return (
    <>
      <div className="panel-body settings">
        <button className="back" onClick={onBack}>← {backLabel}</button>
        <h2>Settings</h2>

        <h3>Appearance</h3>
        <div className="seg full" role="group" aria-label="Theme">
          <button className={basemap === 'light' ? 'on' : ''} onClick={() => onBasemap('light')}>Paper (light)</button>
          <button className={basemap === 'dark' ? 'on' : ''} onClick={() => onBasemap('dark')}>Ink (dark)</button>
        </div>
        <p className="small muted">Map layers, satellite background and filters are under the Layers button on the map.</p>

        <h3>Feedback</h3>
        <p className="small">
          Ideas, bugs or data that looks wrong? <a href={feedbackLink()}>Send feedback</a> – it goes straight to{' '}
          {CONTACT_EMAIL}.
        </p>

        <h3>About</h3>
        <p className="small">
          <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener">Privacy policy</a>
          {' · '}
          <a href={`${import.meta.env.BASE_URL}terms.html`} target="_blank" rel="noopener">Terms of use</a>
        </p>
        <p className="small muted">No account, no cookies, no ads. Your location never leaves your device.</p>
      </div>
      <DataAdmin onRefreshed={onDataRefreshed} />
    </>
  );
}
