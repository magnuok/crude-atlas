/**
 * Which pipelines start or end at a refinery, terminal, gas plant or LNG plant, from where their lines end
 * (scripts/build-tiles.mjs). A pipeline in several pieces ends where no other piece goes on.
 */
const REACH_KM = 2;
const TAKES = {
  oil: new Set(['refinery', 'terminal', 'onshore']),
  gas: new Set(['gasplant', 'lng', 'onshore']),
};
/** "Oil", "Gas", "Condensate", "NGL" …; water, CO₂ and the like go to no plant here */
const fluid = (medium) => (/gas/i.test(medium ?? '') && !/oil/i.test(medium) ? 'gas' : /oil|condensate|ngl|product/i.test(medium ?? '') ? 'oil' : null);
const CELL = 0.1;
const key = (lon, lat) => `${Math.floor(lon / CELL)}|${Math.floor(lat / CELL)}`;

function ends(geometry) {
  const lines = geometry?.type === 'LineString' ? [geometry.coordinates] : geometry?.type === 'MultiLineString' ? geometry.coordinates : [];
  const at = new Map();
  for (const l of lines) for (const [lon, lat] of l.length > 1 ? [l[0], l.at(-1)] : []) {
    const k = `${lon.toFixed(3)}|${lat.toFixed(3)}`;
    at.set(k, { lon, lat, n: (at.get(k)?.n ?? 0) + 1 });
  }
  return [...at.values()].filter((e) => e.n === 1);
}

/** plants [{ id, category, lon, lat }], pipelines [{ id, medium, phase, geometry }] → Map plant id → pipeline ids */
export function plantPipelines(plants, pipelines) {
  const cells = new Map();
  for (const p of plants) { const k = key(p.lon, p.lat); cells.set(k, [...(cells.get(k) ?? []), p]); }
  const out = new Map();
  for (const pipe of pipelines) {
    const takes = TAKES[fluid(pipe.medium)];
    if (!takes || pipe.phase !== 'IN SERVICE') continue;
    for (const { lon, lat } of ends(pipe.geometry)) {
      let best = null;
      const wide = Math.cos((lat * Math.PI) / 180), dx = Math.ceil(REACH_KM / (111.2 * Math.max(wide, 0.05)) / CELL);
      for (let i = -dx; i <= dx; i++) for (let j = -1; j <= 1; j++) {
        for (const p of cells.get(key(lon + i * CELL, lat + j * CELL)) ?? []) {
          const d = Math.hypot((p.lon - lon) * 111.2 * wide, (p.lat - lat) * 111.2);
          if (d <= REACH_KM && takes.has(p.category) && (!best || d < best.d)) best = { p, d };
        }
      }
      if (best && !out.get(best.p.id)?.includes(pipe.id)) out.set(best.p.id, [...(out.get(best.p.id) ?? []), pipe.id]);
    }
  }
  return out;
}
