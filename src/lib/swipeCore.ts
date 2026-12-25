/** px before the direction of a touch is decided: less than the browser waits before it starts to scroll */
const DECIDE = 8;
/** px sideways that turn the page */
const FAR = 70;
/** px and px/ms of a flick, which turns it sooner */
const FLICK_FAR = 24;
const FLICK = 0.3;
/** px along the sides of the screen that belong to the system: Safari's own back and forward */
const EDGE = 20;

/** What a touch on the panel is about: the way it mostly moves – sideways the pages, up or down the text and the sheet. */
export function axisOf(dx: number, dy: number): 'x' | 'y' | null {
  if (Math.hypot(dx, dy) < DECIDE) return null;
  return Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
}

/** Whether a swipe let go here turns the page: `along` and `v` (px/ms) in its direction, `across` up or down. */
export function turns({ along, across, v }: { along: number; across: number; v: number }): boolean {
  if (along <= Math.abs(across) || v <= -FLICK) return false;
  return along > FAR || (along > FLICK_FAR && v >= FLICK);
}

/** How far a swipe has come, 0–1: at 1 it turns the page. */
export const progress = (along: number) => Math.min(Math.max(along / FAR, 0), 1);

export const isEdge = (x: number, width: number) => x < EDGE || x > width - EDGE;
