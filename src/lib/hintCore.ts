/** Where a hint card goes. Tests in scripts/hints.test.mjs. */

export type HintSide = 'below' | 'right' | 'left';
interface Size { width: number; height: number }
interface Box extends Size { left: number; top: number }

/** px between the card and its element, and between the card and the edge of the screen */
const GAP = 8;

/** The card's corner: on `side` of the element, on the opposite side when there is no room, always within the screen. */
export function placeHint(anchor: Box, card: Size, screen: Size, side: HintSide): { left: number; top: number } {
  const right = anchor.left + anchor.width + GAP;
  const left = anchor.left - card.width - GAP;
  const below = anchor.top + anchor.height + GAP;
  const above = anchor.top - card.height - GAP;
  const fitsRight = right + card.width + GAP <= screen.width;
  const fitsBelow = below + card.height + GAP <= screen.height;
  const clamp = (v: number, max: number) => Math.max(GAP, Math.min(v, max - GAP));
  const at =
    side === 'below'
      ? { left: anchor.left + (anchor.width - card.width) / 2, top: fitsBelow || above < GAP ? below : above }
      : {
          left: side === 'right' ? (fitsRight || left < GAP ? right : left) : left >= GAP || !fitsRight ? left : right,
          top: anchor.top + (anchor.height - card.height) / 2,
        };
  return { left: clamp(at.left, screen.width - card.width), top: clamp(at.top, screen.height - card.height) };
}
