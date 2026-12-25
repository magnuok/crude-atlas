/** Phones: where a sideways swipe on the panel leads, at the side it comes from (usePageSwipe). For the eye only: "←" does the same. */
export default function SwipeLabel({ back, forward }: { back: string; forward: string }) {
  return (
    <>
      <span className="swipe-label to-back" aria-hidden>‹ {back}</span>
      <span className="swipe-label to-forward" aria-hidden>{forward} ›</span>
    </>
  );
}
