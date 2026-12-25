/** Bottom-sheet snap points on phones: just the head (tabs), half the screen, or (almost) full screen. */
export type Snap = 'peek' | 'half' | 'full';
export const ORDER: Snap[] = ['peek', 'half', 'full'];

/** px a finger may drift in a tap; beyond it the touch is a drag */
const TAP_SLOP = 12;
/** px the sheet has to be dragged to go one step. The drag starts TAP_SLOP in: about 50 px of finger. */
const STEP = 40;
/** px/ms at which letting go is a throw */
const FLICK = 0.4;
/** ms a throw carries on for */
const CARRY = 180;
/** ms back that the speed is measured over; a finger at rest for as long has none */
const RECENT = 80;

/** Whether a finger that moved this far drags the sheet: past a tap's drift, and more up or down than sideways. */
export const isDrag = (dx: number, dy: number) => Math.abs(dy) > TAP_SLOP && Math.abs(dy) > Math.abs(dx);

/** Where a tap on the handle leads: open or closed. Full screen is only for a drag up. */
export const tapped = (snap: Snap): Snap => (snap === 'half' ? 'peek' : 'half');

/**
 * Where the sheet settles when it is let go at height `h`, moving at `v` px/ms (up is positive): the nearest height
 * to where it was heading, and at least one step on from where it started.
 */
export function afterDrag({ from, h, v, sizes }: { from: Snap; h: number; v: number; sizes: Record<Snap, number> }): Snap {
  const dh = h - sizes[from];
  const thrown = Math.abs(v) >= FLICK;
  if (!thrown && Math.abs(dh) < STEP) return from;
  const heading = h + (thrown ? v * CARRY : 0);
  const nearest = ORDER.reduce((best, s) => (Math.abs(sizes[s] - heading) < Math.abs(sizes[best] - heading) ? s : best));
  // dragged one way and thrown back
  if (thrown && Math.sign(v) !== Math.sign(dh)) return nearest;
  const i = ORDER.indexOf(from);
  const up = dh > 0;
  const step = Math.min(Math.max(i + (up ? 1 : -1), 0), ORDER.length - 1);
  return ORDER[up ? Math.max(step, ORDER.indexOf(nearest)) : Math.min(step, ORDER.indexOf(nearest))];
}

/** The speed of a finger (px/ms, up is positive) over the last moment: one jittery sample does not decide. */
export function createSpeed() {
  let samples: { y: number; t: number }[] = [];
  return {
    add(y: number, t: number) {
      samples = [...samples.filter((s) => t - s.t <= RECENT), { y, t }];
    },
    at(now: number): number {
      const recent = samples.filter((s) => now - s.t <= RECENT);
      const a = recent[0], b = recent[recent.length - 1];
      return a && b.t > a.t ? (a.y - b.y) / (b.t - a.t) : 0;
    },
  };
}
