import type { ReactNode } from 'react';
import type { Lens } from '../types';

/** The panel's tabs; the Explore tab shows the panel of the lens that is on (Oil & gas, Energy & trade …). */
export type Tab = 'explore' | 'companies' | 'mine' | 'nearby' | 'more';
/** Near me lives under Mine (Saved · Near me): it has no rail button of its own */
export const TABS: Tab[] = ['explore', 'companies', 'mine'];
/** phones have no rail: settings, about the data and feedback get a tab of their own */
export const MOBILE_TABS: Tab[] = [...TABS, 'more'];
export const TAB_LABELS: Record<Tab, string> = { explore: 'Explore', companies: 'Companies', mine: 'Mine', nearby: 'Mine', more: 'More' };
export const TAB_HINTS: Record<Tab, string> = {
  explore: 'What is in view – for the lens that is on',
  companies: 'Who produces: companies ranked by production and reserves',
  mine: 'Saved fields, companies, countries, tankers and places – and what is near you',
  nearby: 'What is near your current location',
  more: 'Tour, history, theme, about the data, feedback',
};
/** Panel title of the Explore tab per lens */
export const LENS_TITLES: Record<Lens, string> = { oilgas: 'Explore', energy: 'Energy & trade', emissions: 'Emissions', history: 'History' };
export const svg = (d: ReactNode) => (
  <svg className="tab-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);
export const TAB_ICONS: Record<Tab, ReactNode> = {
  explore: svg(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>),
  nearby: svg(<><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>),
  mine: svg(<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />),
  companies: svg(<><rect x="4" y="3" width="10" height="18" rx="1" /><path d="M14 9h6v12h-6M7 7h4M7 11h4M7 15h4" /></>),
  more: svg(<><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></>),
};
export const GearIcon = () => svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>);
