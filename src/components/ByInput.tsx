/** The word for the pointer at hand: "click" with a mouse, "tap" on a phone or tablet (styles.css, .for-mouse / .for-touch). */
export default function ByInput({ mouse, touch }: { mouse: string; touch: string }) {
  return (
    <>
      <span className="for-mouse">{mouse}</span>
      <span className="for-touch">{touch}</span>
    </>
  );
}
