/** The side panel's width on desktop: dragged by its edge, all the way out to a full page. */


export const RAIL_W: number = 72;
export const PANEL_W: number = 400;
const PANEL_MIN = 340;
/** the least map left beside the panel */
const MAP_MIN = 480;
/** from this width a page has room for two columns (styles.css .panel-wide) */
const WIDE_FROM = 760;

export const maxPanelWidth = (win: number): number => Math.max(PANEL_W, win - RAIL_W - MAP_MIN);
export const clampPanelWidth = (w: number, win: number): number => Math.round(Math.min(maxPanelWidth(win), Math.max(PANEL_MIN, Number(w) || PANEL_W)));
export const isWidePanel = (w: number): boolean => w >= WIDE_FROM;

/** The panel's edge let go at `x` (px from the window's left): its width, or a full page when dragged well past the widest. */
export function dropEdge(x: number, win: number): { width: number; full: boolean } {
  const w = x - RAIL_W;
  return { width: clampPanelWidth(w, win), full: w > maxPanelWidth(win) + MAP_MIN / 3 };
}
