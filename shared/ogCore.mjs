/**
 * The picture of a link preview (functions/share-image.js): a 1200 × 630 map cutout of the shared field, platform,
 * pipeline, company, country, basin or tanker, the way the map shows it in Ink, the app's default theme – CARTO Dark
 * Matter underneath, our fields, pipelines, platforms and production bubbles on top, the shared thing highlighted –
 * with a card that names it. This file only does the arithmetic and writes the SVG; fetching and turning the SVG
 * into a PNG is the function's job. No DOM, so node --test can run it (scripts/og.test.mjs).
 *
 * The picture is drawn at 2× (like a phone screen): a 600 × 315 map view, so labels stay readable in a thumbnail.
 */

export const W = 1200;
export const H = 630;
/** image px per map px */
export const SCALE = 2;
/** the name card along the bottom */
export const BAND = 150;
const MAP_W = W / SCALE;
const MAP_H = (H - BAND) / SCALE;
/** room around the shared thing, in map px */
const PAD = 30;
/** Zooms of the picture count 256 px tiles (Leaflet's); the app's map is one less (MapLibre: 512 px). */
export const MAX_ZOOM = 11;
export const POINT_ZOOM = 9;
/** the highest zoom of the atlas tiles (scripts/build-tiles.mjs MAX_ZOOM) */
export const ATLAS_MAX_ZOOM = 10;
/** the layers of the atlas tiles that a link preview's picture draws */
export const ATLAS_LAYERS = ['fields', 'discoveries', 'pipelines', 'fieldpoints', 'facilities', 'flares', 'emissions', 'storage', 'storagepoints'];

// --- Web Mercator ---------------------------------------------------------------------------------------

const clampLat = (lat) => Math.max(-85.0511, Math.min(85.0511, lat));
/** map px of a position at zoom 0 (the world is 256 px wide) */
export function project(lon, lat) {
  const s = Math.sin((clampLat(lat) * Math.PI) / 180);
  return [((lon + 180) / 360) * 256, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256];
}

/** The whole-number zoom at which a bounding box fits the map part of the picture. */
export function fitZoom(bbox, pointZoom = POINT_ZOOM) {
  const [w, s, e, n] = bbox;
  const [x0, y0] = project(w, n);
  const [x1, y1] = project(e, s);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  if (dx < 1e-6 && dy < 1e-6) return pointZoom;
  const z = Math.log2(Math.min((MAP_W - 2 * PAD) / Math.max(dx, 1e-9), (MAP_H - 2 * PAD) / Math.max(dy, 1e-9)));
  return Math.max(1, Math.min(MAX_ZOOM, Math.floor(z)));
}

/**
 * The view: zoom and the map px (at that zoom) of the picture's top-left corner, with the bounding box's centre
 * in the middle of the map part. Never above the world's top or below its bottom.
 */
export function viewOf(bbox, zoom = fitZoom(bbox)) {
  const k = 2 ** zoom;
  const [x0, y0] = project(bbox[0], bbox[3]);
  const [x1, y1] = project(bbox[2], bbox[1]);
  const cx = ((x0 + x1) / 2) * k;
  const cy = ((y0 + y1) / 2) * k;
  const world = 256 * k;
  const top = Math.max(0, Math.min(world - MAP_H, cy - MAP_H / 2));
  return { zoom, left: cx - MAP_W / 2, top: world < MAP_H ? (world - MAP_H) / 2 : top };
}

/** image px of a position in a view */
export function toImage(view, lon, lat) {
  const k = 2 ** view.zoom;
  const [x, y] = project(lon, lat);
  return [(x * k - view.left) * SCALE, (y * k - view.top) * SCALE];
}

/** The tiles (256 map px at `z`) that cover the whole picture, with where each goes in it (image px). */
export function tilesFor(view, z = view.zoom) {
  const size = 256 * 2 ** (view.zoom - z); // map px per tile at the view's zoom
  const n = 2 ** z;
  const out = [];
  const x0 = Math.floor(view.left / size);
  const x1 = Math.floor((view.left + MAP_W) / size);
  const y0 = Math.max(0, Math.floor(view.top / size));
  const y1 = Math.min(n - 1, Math.floor((view.top + H / SCALE) / size));
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      out.push({ z, x: ((x % n) + n) % n, y, left: (x * size - view.left) * SCALE, top: (y * size - view.top) * SCALE, size: size * SCALE });
  return out;
}

/** The bounding box of the largest polygon of a (Multi)Polygon – Alaska and Hawaii are not what a US link is about. */
export function mainBbox(geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  let best = null;
  let bestArea = -1;
  for (const p of polys) {
    const ring = p[0];
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of ring) {
      w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    }
    const area = (e - w) * (n - s);
    if (area > bestArea) { bestArea = area; best = [w, s, e, n]; }
  }
  return best;
}

/**
 * One country's bounding box: its largest polygon, with the other polygons that lie next to it (Denmark's islands,
 * not Svalbard, Alaska or overseas departments) – a wide, low picture has no room for far-flung parts.
 */
export function countryBbox(geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const boxes = polys.map((p) => {
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of p[0]) {
      w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    }
    return [w, s, e, n];
  });
  const main = mainBbox(geometry);
  if (!main) return null;
  // within 1.5° of the main part: Zealand, Northern Ireland, Hokkaido – not Svalbard (5°) or Alaska
  const near = [main[0] - 1.5, main[1] - 1.5, main[2] + 1.5, main[3] + 1.5];
  const out = [...main];
  for (const b of boxes) {
    if (b[0] < near[2] && near[0] < b[2] && b[1] < near[3] && near[1] < b[3]) {
      out[0] = Math.min(out[0], b[0]); out[1] = Math.min(out[1], b[1]); out[2] = Math.max(out[2], b[2]); out[3] = Math.max(out[3], b[3]);
    }
  }
  return out;
}

// --- drawing --------------------------------------------------------------------------------------------

export const COLORS = {
  hc: { OIL: '#22c55e', 'OIL/GAS': '#eab308', 'OIL/CONDENSATE': '#84cc16', GAS: '#ef4444', 'GAS/CONDENSATE': '#f97316' },
  hcFallback: '#94a3b8',
  pipe: { Gas: '#f87171', Oil: '#4ade80', Condensate: '#fb923c', 'Oil/gas': '#facc15', Water: '#38bdf8', 'Co2 injection': '#0d9488' },
  /** CO₂ storage: STORAGE_COLOR of storageCore.ts */
  storage: '#0d9488',
  pipeFallback: '#94a3b8',
  facility: { fixed: '#38bdf8', ship: '#f472b6', floater: '#c084fc', subsea: '#a3a3a3', onshore: '#facc15', landfall: '#fde68a', loading: '#2dd4bf', wind: '#5eead4', refinery: '#fb923c', lng: '#818cf8', gasplant: '#f87171', terminal: '#a3e635', compressor: '#94a3b8', other: '#cbd5e1' },
  /** VESSEL_COLORS of src/lib/ais.ts */
  vessel: { shuttle: '#e11d48', crude: '#d97706', lng: '#2563eb', lpg: '#0891b2', product: '#78716c' },
  /** the card: the panels of the app's Ink theme (.theme-dark in src/styles.css) */
  card: '#171921',
  rule: '#34353a',
  text: '#f1ebdd',
  muted: '#a39c8d',
  accent: '#f0a73a',
  /** around names and marks, as on the app's dark map (src/map/layers.ts) */
  halo: '#0b1020',
};

/** The colour of the shared thing: the dot on the card, and its marker when the tiles do not have it. */
export function dotColor(geo) {
  if (geo.hc) return COLORS.hc[String(geo.hc).toUpperCase()] ?? COLORS.hcFallback;
  if (geo.category) return COLORS.facility[geo.category] ?? COLORS.facility.other;
  if (geo.medium) return COLORS.pipe[geo.medium] ?? COLORS.pipeFallback;
  if (geo.vessel) return COLORS.vessel[geo.vessel.c] ?? COLORS.accent;
  return geo.kind === 'storage' ? COLORS.storage : COLORS.accent;
}

// --- the background map: CARTO's vector tiles (Protomaps schema), drawn like Dark Matter -------------------

export const BASE = { land: '#0e0e0e', water: '#2c353c', border: '#666666', road: '#414758', roadCase: '#1a1a1a', label: '#aebfcf', country: '#9eb6bd' };

/** Water, borders and main roads of one tile (image px features from the layers water, boundaries, roads). */
export function drawBasemap(features, zoom) {
  const water = [], borders = [], roads = [];
  for (const f of features) {
    const p = f.props ?? {};
    if (f.layer === 'water' && f.type === 3) water.push(pathOf(f.parts, true));
    else if (f.layer === 'water' && f.type === 2 && zoom >= 9 && (p.kind === 'river' || p.kind_detail === 'river')) roads.push(`<path d="${pathOf(f.parts, false)}" fill="none" stroke="${BASE.water}" stroke-width="2"/>`);
    else if (f.layer === 'boundaries' && f.type === 2 && Number(p.kind_detail) === 2) borders.push(pathOf(f.parts, false));
    else if (f.layer === 'roads' && f.type === 2 && zoom >= 6) {
      const major = p.kind_detail === 'motorway' || p.kind_detail === 'trunk' || (zoom >= 8 && p.kind_detail === 'primary');
      if (major && !p.is_link) roads.push(pathOf(f.parts, false));
    }
  }
  const roadSvg = roads.filter((r) => !r.startsWith('<')).join('');
  return [
    water.length ? `<path d="${water.join('')}" fill="${BASE.water}" fill-rule="nonzero"/>` : '',
    ...roads.filter((r) => r.startsWith('<')),
    roadSvg ? `<path d="${roadSvg}" fill="none" stroke="${BASE.roadCase}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="${roadSvg}" fill="none" stroke="${BASE.road}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : '',
    borders.length ? `<path d="${borders.join('')}" fill="none" stroke="${BASE.border}" stroke-width="2" stroke-dasharray="8 4" stroke-linejoin="round"/>` : '',
  ].join('');
}

/**
 * Place names – countries when zoomed out, then the largest cities – without overlaps, never over the card or
 * the shared feature (`avoid`: image px boxes [x0, y0, x1, y1]). `places`: { x, y, props } once per place.
 */
export function placeLabels(places, zoom, avoid = [], max = 10) {
  const taken = [...avoid];
  const out = [];
  const cands = places
    .filter(({ props: p }) => p.name && (p.kind === 'country' ? zoom <= 7 : p.kind === 'locality' && (p.min_zoom ?? 99) <= zoom + 1))
    .sort((a, b) => (a.props.kind === 'country' ? -1 : 0) - (b.props.kind === 'country' ? -1 : 0) || (b.props.population_rank ?? 0) - (a.props.population_rank ?? 0) || (b.props.population ?? 0) - (a.props.population ?? 0));
  for (const { x, y, props: p } of cands) {
    if (out.length >= max) break;
    const country = p.kind === 'country';
    const name = String(p['name:en'] ?? p.name);
    const text = country ? name.toUpperCase() : name;
    const size = country ? 22 : (p.population_rank ?? 0) >= 10 ? 26 : 23;
    const w = text.length * size * (country ? 0.68 : 0.56);
    const tx = country ? x - w / 2 : x + 9;
    const box = [tx - 4, y - size * 0.8, tx + w + 4, y + size * 0.35];
    if (box[0] < 4 || box[2] > W - 4 || box[1] < 4 || box[3] > H - BAND - 26) continue;
    if (taken.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue;
    taken.push(box);
    const halo = `stroke="${COLORS.halo}" stroke-width="5" stroke-opacity="0.85" paint-order="stroke" stroke-linejoin="round"`;
    out.push(country
      ? `<text x="${r1(x)}" y="${r1(y)}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="${size}" letter-spacing="3" fill="${BASE.country}" ${halo}>${esc(text)}</text>`
      : `<circle cx="${r1(x)}" cy="${r1(y - size * 0.25)}" r="4.5" fill="${BASE.label}" stroke="${COLORS.halo}" stroke-width="2"/><text x="${r1(tx)}" y="${r1(y)}" font-family="Inter" font-size="${size}" fill="${BASE.label}" ${halo}>${esc(text)}</text>`);
  }
  return out.join('');
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (v) => Math.round(v * 10) / 10;

/** An SVG path of rings or lines given in image px. */
export function pathOf(parts, close) {
  let d = '';
  for (const pts of parts) {
    if (pts.length < 2) continue;
    d += `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) d += `L${r1(pts[i][0])} ${r1(pts[i][1])}`;
    if (close) d += 'Z';
  }
  return d;
}

/** Bubble radius in image px – the map's: area ∝ production, larger when zoomed in. */
export function bubbleRadius(oe12, zoom) {
  const k = zoom <= 4 ? 3.5 * 2 ** ((zoom - 4) / 2) : zoom >= 8 ? 7 : 3.5 + ((zoom - 4) / 4) * 3.5;
  // a little smaller than on the map: a thumbnail has no hover to tell crowded bubbles apart
  return Math.sqrt(Math.max(0, oe12)) * k * SCALE * 0.6;
}

/**
 * The map's own layer, from decoded tile features in image px:
 * { layer: 'fields'|'pipelines'|'facilities'|'fieldpoints'|…, type: 1|2|3, parts: [[x,y]…][], props }.
 * Returns { base, top, found }: `top` is the shared feature (`selectedId`), drawn stronger and after every `base`.
 */
export function drawFeatures(features, zoom, selectedId) {
  const fields = [], pipes = [], bubbles = [], dots = [], sel = [];
  let found = false;
  for (const f of features) {
    const p = f.props ?? {};
    const isSel = selectedId != null && p.id === selectedId;
    if (isSel) found = true;
    if (f.layer === 'fields' || f.layer === 'discoveries' || f.layer === 'licences') {
      if (f.type !== 3 || f.layer === 'licences') continue;
      const c = COLORS.hc[String(p.hc).toUpperCase()] ?? COLORS.hcFallback;
      const d = pathOf(f.parts, true);
      if (isSel) sel.push(`<path d="${d}" fill="${c}" fill-opacity="0.55" stroke="${COLORS.halo}" stroke-width="8" stroke-linejoin="round" paint-order="stroke"/><path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`);
      else fields.push(`<path d="${d}" fill="${c}" fill-opacity="${f.layer === 'discoveries' ? 0.18 : 0.3}" stroke="${c}" stroke-opacity="0.8" stroke-width="1.5"${f.layer === 'discoveries' ? ' stroke-dasharray="5 4"' : ''}/>`);
    } else if (f.layer === 'pipelines' && f.type === 2) {
      const c = COLORS.pipe[p.medium] ?? COLORS.pipeFallback;
      const d = pathOf(f.parts, false);
      if (isSel) sel.push(`<path d="${d}" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
      else pipes.push(`<path d="${d}" fill="none" stroke="${c}" stroke-opacity="0.85" stroke-width="${Number(p.dimension) >= 24 ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round"/>`);
    } else if (f.layer === 'storage' && f.type === 3) {
      // CO₂ storage: only the area that was shared
      const d = pathOf(f.parts, true);
      if (isSel) sel.push(`<path d="${d}" fill="${COLORS.storage}" fill-opacity="0.35" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/><path d="${d}" fill="none" stroke="${COLORS.storage}" stroke-width="3" stroke-linejoin="round"/>`);
    } else if (f.type === 1) {
      for (const pts of f.parts) for (const [x, y] of pts) {
        if (f.layer === 'fieldpoints') {
          const oe = Number(p.oe12) || 0;
          if (oe <= 0) continue;
          const c = COLORS.hc[String(p.hc).toUpperCase()] ?? COLORS.hcFallback;
          bubbles.push({ oe, svg: `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(bubbleRadius(oe, zoom))}" fill="${c}" fill-opacity="${isSel ? 0.8 : 0.55}" stroke="${isSel ? '#fff' : c}" stroke-width="${isSel ? 5 : 2}"/>` });
        } else if (f.layer === 'storagepoints') {
          if (isSel) sel.push(marker(x, y, COLORS.storage));
        } else if (f.layer === 'facilities' || f.layer === 'flares' || f.layer === 'emissions') {
          const c = f.layer === 'facilities' ? COLORS.facility[p.category] ?? COLORS.facility.other : f.layer === 'flares' ? '#f59e0b' : '#64748b';
          if (isSel) sel.push(marker(x, y, c));
          // platforms when zoomed in; flaring and emission sites only when they are what was shared
          else if (f.layer === 'facilities' && zoom >= 7 && p.category !== 'subsea') dots.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${zoom >= 9 ? 6 : 4.5}" fill="${c}" stroke="${COLORS.halo}" stroke-width="1.5"/>`);
        }
      }
    }
  }
  // big bubbles first, so the small ones stay visible
  bubbles.sort((a, b) => b.oe - a.oe);
  return { base: [...fields, ...pipes, ...bubbles.map((b) => b.svg), ...dots].join(''), top: sel.join(''), found };
}

/** A company's fields as bubbles of its equity production (area ∝ equity), largest first underneath. */
export function companyBubbles(view, fields, zoom) {
  const out = [];
  for (const f of fields) {
    if (!(f.eq > 0)) continue;
    const [x, y] = toImage(view, f.lon, f.lat);
    // larger than the map's bubbles: they are the picture
    const r = Math.min(60, Math.max(6, Math.sqrt(f.eq) * 9 * 2 ** ((zoom - 4) / 3)));
    if (x < -r || x > W + r || y < -r || y > H - BAND + r) continue;
    const c = COLORS.hc[String(f.hc).toUpperCase()] ?? COLORS.hcFallback;
    out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${c}" fill-opacity="0.75" stroke="${COLORS.halo}" stroke-width="2.5"/>`);
  }
  return out.join('');
}

/** The highlight of a point: a halo, a white ring and the colour. */
export function marker(x, y, color) {
  return `<circle cx="${r1(x)}" cy="${r1(y)}" r="30" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-opacity="0.5" stroke-width="2"/><circle cx="${r1(x)}" cy="${r1(y)}" r="12" fill="${color}" stroke="#fff" stroke-width="5"/>`;
}

/** A tanker: an arrow along its course (degrees), or a dot when it has none. */
export function shipMarker(x, y, color, course) {
  const halo = `<circle cx="${r1(x)}" cy="${r1(y)}" r="34" fill="${color}" fill-opacity="0.15" stroke="${color}" stroke-opacity="0.45" stroke-width="2"/>`;
  if (course == null || Number.isNaN(course)) return halo + `<circle cx="${r1(x)}" cy="${r1(y)}" r="12" fill="${color}" stroke="#fff" stroke-width="4"/>`;
  return halo + `<path d="M0 -22 L13 16 L0 9 L-13 16 Z" transform="translate(${r1(x)} ${r1(y)}) rotate(${Math.round(course)})" fill="${color}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>`;
}

/** The outline of a country (GeoJSON (Multi)Polygon) in a view. */
export function outlinePath(view, geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return pathOf(polys.flatMap((p) => p.map((ring) => ring.map(([lon, lat]) => toImage(view, lon, lat)))), true);
}

/** Text that fits: cut with "…" when wider than `max` px (Inter, approximate widths). */
export function fitText(text, size, max, bold = false) {
  const per = size * (bold ? 0.6 : 0.52);
  let s = String(text);
  if (s.length * per <= max) return s;
  // "665 kboe/d · operator … · on stream 2019": leave out whole parts from the end before cutting a word
  const parts = s.split(' · ');
  while (parts.length > 1 && s.length * per > max) {
    parts.pop();
    s = parts.join(' · ');
  }
  if (s.length * per <= max) return s;
  const n = Math.max(1, Math.floor(max / per) - 1);
  return s.slice(0, n).trimEnd() + '…';
}

/** The whole picture. `tiles`: [{ left, top, size, href }]; `overlay`: SVG drawn on the map. */
export function composeSvg({ tiles = [], overlay = '', kicker = '', title = '', line = '', dot = COLORS.accent, attribution = '© OpenStreetMap contributors © CARTO' }) {
  const img = tiles.map((t) => `<image x="${r1(t.left)}" y="${r1(t.top)}" width="${t.size}" height="${t.size}" href="${t.href}" preserveAspectRatio="none"/>`).join('');
  const top = H - BAND;
  const titleSize = title.length > 26 ? 46 : 54;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
    + `<rect width="${W}" height="${H}" fill="${BASE.land}"/>`
    + img
    + `<g>${overlay}</g>`
    + `<text x="${W - 14}" y="${top - 12}" text-anchor="end" font-family="Inter" font-size="15" fill="${COLORS.muted}" stroke="${COLORS.halo}" stroke-width="4" stroke-opacity="0.8" paint-order="stroke">${esc(attribution)}</text>`
    + `<rect x="0" y="${top}" width="${W}" height="${BAND}" fill="${COLORS.card}"/>`
    + `<rect x="0" y="${top}" width="${W}" height="2" fill="${COLORS.rule}"/>`
    + `<circle cx="58" cy="${top + 42}" r="8" fill="${dot}"/>`
    + `<text x="76" y="${top + 50}" font-family="Inter" font-weight="700" font-size="22" letter-spacing="1.5" fill="${COLORS.muted}">${esc(fitText(kicker.toUpperCase(), 22, 760, true))}</text>`
    + `<text x="48" y="${top + 104}" font-family="Inter" font-weight="700" font-size="${titleSize}" fill="${COLORS.text}">${esc(fitText(title, titleSize, 860, true))}</text>`
    + `<text x="48" y="${top + 136}" font-family="Inter" font-size="24" fill="${COLORS.muted}">${esc(fitText(line, 24, 900))}</text>`
    + `<text x="${W - 48}" y="${top + 62}" text-anchor="end" font-family="Inter" font-weight="700" font-size="30" fill="${COLORS.text}">Crude Atlas</text>`
    + `<text x="${W - 48}" y="${top + 94}" text-anchor="end" font-family="Inter" font-size="20" fill="${COLORS.accent}">crudeatlas.app</text>`
    + `</svg>`;
}
