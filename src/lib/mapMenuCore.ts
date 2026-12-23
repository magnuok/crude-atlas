/** The map menu (right-click / long press): plain helpers. */


/** "59.6175° N, 5.5031° E" */
export function formatLatLon(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(4)}° ${lon < 0 ? 'W' : 'E'}`;
}

/** Where a menu of w × h opened at (x, y) goes so it stays `margin` px inside a viewport of vw × vh. */
export function clampMenu(x: number, y: number, w: number, h: number, vw: number, vh: number, margin: number = 8): { left: number; top: number } {
  return {
    left: Math.max(margin, Math.min(x, vw - w - margin)),
    top: Math.max(margin, Math.min(y, vh - h - margin)),
  };
}

/** The id of a saved spot: its position to four decimals (~10 m). */
export function placeId(lat: number, lon: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}
