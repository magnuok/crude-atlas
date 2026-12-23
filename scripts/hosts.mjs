/** Where a field sits on the map: on its main installation. For build-tiles.mjs and fetch-site-emissions.mjs. */

/** [west, south, east, north] of a geometry */
export function bboxOf(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      if (c[0] < b[0]) b[0] = c[0];
      if (c[1] < b[1]) b[1] = c[1];
      if (c[0] > b[2]) b[2] = c[0];
      if (c[1] > b[3]) b[3] = c[1];
    } else c.forEach(walk);
  };
  walk(g.coordinates);
  return b.map((v) => Math.round(v * 1e4) / 1e4);
}

/**
 * Production is reported per field, but offshore it is the platform or FPSO that produces: a field's bubble
 * sits on its main processing installation (from the facilities' "belongs to field" link) when there is one
 * within reach of the field, else on the field itself.
 */
const HOST_RANK = { floater: 4, ship: 4, fixed: 3, onshore: 2 };
export function fieldHosts(fields, facilities) {
  const fieldOf = new Map(); // npdid → { id, bbox }
  for (const f of fields) if (f.properties.npdid != null && f.geometry) fieldOf.set(String(f.properties.npdid), { id: f.properties.id, b: bboxOf(f.geometry) });
  const best = new Map(); // field id → { coords, rank }
  for (const f of facilities) {
    const p = f.properties;
    if (!p.processing || p.active === false || p.belongsToKind !== 'FIELD' || f.geometry?.type !== 'Point' || !(p.category in HOST_RANK)) continue;
    const field = fieldOf.get(String(p.belongsToNpdid));
    if (!field) continue;
    const [lon, lat] = f.geometry.coordinates;
    const { b } = field;
    // a link to a far-away plant (an onshore terminal of an offshore field) does not move the bubble
    if (lon < b[0] - 0.3 || lon > b[2] + 0.3 || lat < b[1] - 0.3 || lat > b[3] + 0.3) continue;
    const rank = HOST_RANK[p.category] * 1e5 - (Date.parse(p.startup ?? '') / 864e5 || 0); // earliest of the best kind
    const cur = best.get(field.id);
    if (!cur || rank > cur.rank) best.set(field.id, { coords: [lon, lat], rank, name: p.name });
  }
  return best;
}
