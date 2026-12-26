/** The side panel's width on desktop: dragged by its edge, all the way out to a full page. */


export const RAIL_W: number = 72;
export const PANEL_W: number = 400;
const PANEL_MIN = 340;
/** the least map left beside the panel */
const MAP_MIN = 480;
/** in a small window (an iPad held upright) the panel gives the map this much before it keeps its default width… */
const MAP_SMALL = 440;
/** …down to this: three numbers beside each other, and the buttons of a page in one row */
const PANEL_SMALL = 360;
/** beside less map than this, what lies on the map is laid out as on a phone (styles.css .map-narrow) */
const NARROW_MAP = 560;
/** from this width a page has room for two columns (styles.css .panel-wide) */
const WIDE_FROM = 760;

/** `win`: the window without the safe areas at its sides */
export const maxPanelWidth = (win: number): number => Math.max(Math.min(PANEL_W, Math.max(PANEL_SMALL, win - RAIL_W - MAP_SMALL)), win - RAIL_W - MAP_MIN);
export const clampPanelWidth = (w: number, win: number): number => Math.round(Math.min(maxPanelWidth(win), Math.max(PANEL_MIN, Number(w) || PANEL_W)));
export const isWidePanel = (w: number): boolean => w >= WIDE_FROM;
export const isNarrowMap = (w: number): boolean => w < NARROW_MAP;

/** The panel's edge let go at `x` (px from the rail's left): its width, or a full page when dragged well past the widest. */
export function dropEdge(x: number, win: number): { width: number; full: boolean } {
  const w = x - RAIL_W;
  return { width: clampPanelWidth(w, win), full: w > maxPanelWidth(win) + MAP_MIN / 3 };
}
