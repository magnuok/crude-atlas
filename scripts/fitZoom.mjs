const mercatorY = (lat) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

/** The whole zoom level at which a box [w, s, e, n] fits a map of `px` by `px` (512 px tiles). A point: Infinity. */
/** @param {number[]} box */
export function fitZoom([w, s, e, n], px = 400) {
  const span = Math.max((e - w) / 360, mercatorY(s) - mercatorY(n));
  return span > 0 ? Math.floor(Math.log2(px / 512 / span)) : Infinity;
}
