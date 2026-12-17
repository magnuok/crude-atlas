/** The map menu (right-click / long press): plain helpers; types in mapMenuCore.d.mts. */

/** "59.6175° N, 5.5031° E" */
export function formatLatLon(lat, lon) {
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? 'W' : 'E'}`;
}

/** Where a menu of w × h opened at (x, y) goes so it stays `margin` px inside a viewport of vw × vh. */
export function clampMenu(x, y, w, h, vw, vh, margin = 8) {
  return {
    left: Math.max(margin, Math.min(x, vw - w - margin)),
    top: Math.max(margin, Math.min(y, vh - h - margin)),
  };
}

/** The id of a saved spot: its position to four decimals (~10 m). */
export function placeId(lat, lon) {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}
