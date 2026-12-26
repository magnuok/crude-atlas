import Logo from '../components/Logo';
import { hint } from '../lib/glossary.ts';
import { HistoryIcon, InsightsIcon, TourIcon } from '../components/icons';
import { GearIcon, MOBILE_TABS, TABS, TAB_ICONS, TAB_LABELS, type Tab } from './tabs';

interface RailProps {
  /** whether the panel shows this tab, or would when opened */
  tabShown: (t: Tab) => boolean;
  panelOpen: boolean;
  /** a feature's fact box is open over the tab */
  detailOpen: boolean;
  historyShown: boolean;
  settingsOpen: boolean;
  tourReady: boolean;
  onTab: (t: Tab) => void;
  onTour: () => void;
  onHistory: () => void;
  onSettings: () => void;
}

/** Desktop: the bar of buttons along the left edge. */
export function Rail({ tabShown, panelOpen, detailOpen, historyShown, settingsOpen, tourReady, onTab, onTour, onHistory, onSettings }: RailProps) {
  const insightsOn = tabShown('insights');
  const historyIsOn = historyShown && panelOpen && !detailOpen;
  return (
    <nav className="rail" aria-label="Main">
      <button className="rail-logo" onClick={() => onTab('explore')} title="Crude Atlas – the world's oil & gas, on one map" aria-label="Crude Atlas">
        <Logo size={30} />
      </button>
      {TABS.map((t) => {
        const here = tabShown(t);
        const on = panelOpen && here && !detailOpen;
        return (
          <button key={t} className={`rail-btn${on ? ' on' : ''}${here && panelOpen ? ' current' : ''}`} onClick={() => onTab(t)} {...hint(`menu-${t}`, { side: 'right' })} aria-pressed={on}>
            {TAB_ICONS[t]}
            <span>{TAB_LABELS[t]}</span>
          </button>
        );
      })}
      <span className="rail-sep" aria-hidden />
      <button className="rail-btn" onClick={onTour} disabled={!tourReady} {...hint('menu-tour', { side: 'right' })}>
        <TourIcon />
        <span>Tour</span>
      </button>
      <button className={`rail-btn${historyIsOn ? ' on' : ''}`} onClick={onHistory} {...hint('view-history', { side: 'right' })} aria-pressed={historyIsOn}>
        <HistoryIcon />
        <span>History</span>
      </button>
      <button className={`rail-btn${insightsOn && panelOpen && !detailOpen ? ' on' : ''}${insightsOn && panelOpen ? ' current' : ''}`} onClick={() => onTab('insights')} {...hint('menu-insights', { side: 'right' })} aria-pressed={insightsOn && panelOpen && !detailOpen}>
        <InsightsIcon />
        <span>{TAB_LABELS.insights}</span>
      </button>
      <button className={`rail-btn rail-bottom${settingsOpen ? ' on' : ''}`} onClick={onSettings} {...hint('menu-settings', { side: 'right' })} aria-expanded={settingsOpen}>
        <GearIcon />
        <span>Settings</span>
      </button>
    </nav>
  );
}

/** Phones: the tabs at the head of the bottom sheet. */
export function TabBar({ tabShown, onTab }: Pick<RailProps, 'tabShown' | 'onTab'>) {
  return (
    <div className="toolbar">
      <div className="tabs" role="tablist">
        {MOBILE_TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tabShown(t)} className={tabShown(t) ? 'on' : ''} onClick={() => onTab(t)} {...hint(`menu-${t}`)}>
            {TAB_ICONS[t]}
            <span>{TAB_LABELS[t]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
