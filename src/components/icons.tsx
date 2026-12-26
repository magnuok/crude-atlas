import type { ReactNode } from 'react';

const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="tab-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);

/** Tour, History and Insights: the rail on desktop, the top of the More tab on phones. */
export const TourIcon = () => <Icon><circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l5.5-3.5z" fill="currentColor" /></Icon>;
export const HistoryIcon = () => <Icon><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3" /><path d="M3.5 3.8v4.5H8M12 7.5V12l3.2 2" /></Icon>;
export const InsightsIcon = () => <Icon><path d="M9 17.5h6M10 20.5h4" /><path d="M8.5 14.5a6 6 0 1 1 7 0c-.6.5-.9 1.2-.9 3h-5.2c0-1.8-.3-2.5-.9-3z" /></Icon>;
