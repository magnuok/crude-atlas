export const RAIL_W: number;
export const PANEL_W: number;
export function maxPanelWidth(win: number): number;
export function clampPanelWidth(w: number, win: number): number;
export function isWidePanel(w: number): boolean;
export function dropEdge(x: number, win: number): { width: number; full: boolean };
