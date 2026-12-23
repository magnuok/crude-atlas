/**
 * Room for the map between the search box and the sheet.
 *
 * MapLibre throws when the padding is as high as the map: a shared link opened on a phone lying on its side (340 px
 * high) reserved all of it and took the whole app down.
 */

export interface Padding { top: number; bottom: number; left: number; right: number }

/** This much of the map is left to fit something into: 160 px (on a very small map half of it), and never under 30 % */
const ROOM_PX = 160;
const ROOM_SHARE = 0.3;

/** `far` (bottom, right) gives way before `near` (top, left) */
function shrink(near: number, far: number, size: number) {
  const free = Math.max(0, Math.floor(size - Math.max(size * ROOM_SHARE, Math.min(ROOM_PX, size * 0.5))));
  const n = Math.min(near, free);
  return [n, Math.min(far, free - n)];
}

export function fitPadding({ top, bottom, left, right }: Padding, width: number, height: number): Padding {
  const [t, b] = shrink(top, bottom, height);
  const [l, r] = shrink(left, right, width);
  return { top: t, bottom: b, left: l, right: r };
}
