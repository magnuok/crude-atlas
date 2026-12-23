/**
 * Cloudflare Pages Function for "/share-image?id=…" (same parameters as a shared link, plus v = data version):
 * the 1200 × 630 PNG of a link preview – a map cutout of the shared field, platform, pipeline, company, country,
 * basin or tanker with a card that names it. functions/index.js puts its address into og:image.
 *
 *  - background: CARTO's vector tiles – the app's background map (Positron) – drawn here: water, borders, main
 *    roads and place names (the raster tiles want an API key; attribution in the picture)
 *  - on top: our own vector tiles (tiles/atlas.pmtiles of the current data version, read with range requests):
 *    fields, pipelines, production bubbles and platforms, the shared feature highlighted
 *  - the drawing is SVG (shared/ogCore.mjs), turned into a PNG by resvg (WebAssembly), with Inter from
 *    /share/ (static files of the site)
 *
 * A picture takes ~0.2–0.3 s of CPU, more than the Workers Free plan's 10 ms – it needs Workers Paid. Each one is
 * cached for a week per place and data version (cacheKey), so it is drawn once for each – whatever else the address
 * says. The `v` in the address is for the caches of the chat apps, which keep a picture per address.
 * Anything that fails sends the generic /og.png instead, so a preview never loses its picture.
 */
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { cacheKey, previewTarget } from '../shared/previewCore.mjs';
import { resolveTarget, versionOf } from '../shared/previewData.mjs';
import {
  ATLAS_MAX_ZOOM, COLORS, H, POINT_ZOOM, W, composeSvg, countryBbox, drawBasemap, drawFeatures, fitZoom, marker,
  companyBubbles, outlinePath, placeLabels, shipMarker, tilesFor, toImage, viewOf,
} from '../shared/ogCore.mjs';

const WEEK = 7 * 24 * 3600;
/** the style that names the current CARTO vector tiles (the same one the app loads) */
const BASEMAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
const BASEMAP_LAYERS = ['water', 'boundaries', 'roads', 'places'];
/** the layers drawn from the atlas tiles */
const LAYERS = ['fields', 'discoveries', 'pipelines', 'fieldpoints', 'facilities', 'flares', 'emissions'];

let ready = null;
const fonts = { buffers: null };

async function getText(url, ttl = 3600) {
  const r = await fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

/** A pmtiles source that reads ranges through Cloudflare's cache. */
class CachedSource {
  constructor(url) { this.url = url; }
  getKey() { return this.url; }
  async getBytes(offset, length) {
    const r = await fetch(this.url, { headers: { range: `bytes=${offset}-${offset + length - 1}` }, cf: { cacheTtl: WEEK, cacheEverything: true } });
    if (!r.ok) throw new Error(`${r.status} ${this.url}`);
    const data = await r.arrayBuffer();
    // a server that ignores Range sends everything
    return { data: r.status === 200 && data.byteLength > length ? data.slice(offset, offset + length) : data };
  }
}
let archive = null;
const atlasOf = (url) => (archive?.url === url ? archive.pm : (archive = { url, pm: new PMTiles(new CachedSource(url)) }).pm);

/** Tile bytes, gunzipped when the server sent them compressed without saying so. */
async function tileBytes(res) {
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/**
 * Decoded features of the tiles covering a view, in image px: lines and areas per tile (to be clipped to it),
 * points once each. `get(t)` returns the tile's bytes or null.
 */
async function readTiles(tiles, layers, get) {
  const perTile = [];
  const points = new Map();
  await Promise.all(
    tiles.map(async (t, i) => {
      const bytes = await get(t).catch(() => null);
      if (!bytes) return;
      const vt = new VectorTile(new Pbf(bytes));
      const shapes = [];
      for (const name of layers) {
        const layer = vt.layers[name];
        if (!layer) continue;
        const k = t.size / layer.extent;
        for (let j = 0; j < layer.length; j++) {
          const f = layer.feature(j);
          if (name === 'roads' && !/motorway|trunk|primary/.test(String(f.properties.kind_detail))) continue;
          const parts = f.loadGeometry().map((ring) => ring.map((p) => [t.left + p.x * k, t.top + p.y * k]));
          const feat = { layer: name, type: f.type, parts, props: f.properties };
          if (f.type === 1) {
            // a point in a neighbour's buffer comes again: keep it once
            const key = `${name}|${f.properties.id ?? f.properties.name ?? `${Math.round(parts[0]?.[0]?.[0])},${Math.round(parts[0]?.[0]?.[1])}`}`;
            if (!points.has(key)) points.set(key, feat);
          } else shapes.push(feat);
        }
      }
      perTile[i] = { t, shapes };
    }),
  );
  return { perTile: perTile.filter(Boolean), points: [...points.values()] };
}

/** A tile's clip, 1 px wider on each side so neighbouring tiles overlap and leave no hairline seam */
const clipOf = (id, t) => `<clipPath id="${id}"><rect x="${t.left - 1}" y="${t.top - 1}" width="${t.size + 2}" height="${t.size + 2}"/></clipPath>`;

/**
 * The picture's zoom counts 256 px tiles; the app's map (MapLibre) and both tile sets count 512 px tiles, one zoom
 * less for the same scale. Styles and tile choice follow the map's zoom, so the picture shows what the map shows.
 */
const mapZoom = (view) => Math.max(0, view.zoom - 1);

/** CARTO's background map: { svg, places }. */
async function basemap(view) {
  const style = JSON.parse(await getText(BASEMAP_STYLE, 24 * 3600));
  const tmpl = Object.values(style.sources).find((s) => s.type === 'vector')?.tiles?.[0];
  if (!tmpl) return { svg: '', places: [] };
  const z = Math.max(0, Math.min(14, mapZoom(view)));
  const { perTile, points } = await readTiles(tilesFor(view, z), BASEMAP_LAYERS, async (t) => {
    const r = await fetch(tmpl.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y), { cf: { cacheTtl: 30 * 24 * 3600, cacheEverything: true } });
    return r.ok ? tileBytes(r) : null;
  });
  const defs = [], groups = [];
  perTile.forEach(({ t, shapes }, i) => {
    const svg = drawBasemap(shapes, mapZoom(view));
    if (!svg) return;
    defs.push(clipOf(`b${i}`, t));
    groups.push(`<g clip-path="url(#b${i})">${svg}</g>`);
  });
  return { svg: `<defs>${defs.join('')}</defs>${groups.join('')}`, places: points.filter((p) => p.layer === 'places').map((p) => ({ x: p.parts[0][0][0], y: p.parts[0][0][1], props: p.props })) };
}

/** Our layers in the view: { base, top, found } – `top` is the shared feature, drawn above everything else. */
async function atlasOverlay(view, dataBase, version, selectedId, bubbles = true) {
  const pm = atlasOf(`${dataBase}/tiles/atlas.pmtiles?v=${encodeURIComponent(version)}`);
  const { perTile, points } = await readTiles(tilesFor(view, Math.min(mapZoom(view), ATLAS_MAX_ZOOM)), LAYERS, async (t) => {
    const res = await pm.getZxy(t.z, t.x, t.y);
    return res?.data ? new Uint8Array(res.data) : null;
  });
  const defs = [], base = [], top = [];
  let found = false;
  perTile.forEach(({ t, shapes }, i) => {
    const d = drawFeatures(shapes, mapZoom(view), selectedId);
    if (d.found) found = true;
    if (!d.base && !d.top) return;
    defs.push(clipOf(`a${i}`, t));
    if (d.base) base.push(`<g clip-path="url(#a${i})">${d.base}</g>`);
    if (d.top) top.push(`<g clip-path="url(#a${i})">${d.top}</g>`);
  });
  const p = drawFeatures(bubbles ? points : points.filter((f) => f.layer !== 'fieldpoints'), mapZoom(view), selectedId);
  return { base: `<defs>${defs.join('')}</defs>${base.join('')}${p.base}`, top: top.join('') + p.top, found: found || p.found };
}

async function render(target, env, origin) {
  const r = await resolveTarget(target, { dataUrl: env.DATA_URL, getText, withFields: true });
  if (!r?.geo) return null;
  const { geo, d } = r;
  let bbox = geo.bbox;
  let outline = null;
  if (geo.country) {
    const world = JSON.parse(await getText(`${geo.base}/countries.geojson`, 24 * 3600));
    const f = world.features.find((x) => x.properties.code === geo.country);
    if (f) {
      bbox = countryBbox(f.geometry);
      outline = f.geometry;
    }
  }
  if (!bbox) return null;
  const view = viewOf(bbox, geo.zoom ?? fitZoom(bbox, POINT_ZOOM));

  const none = { base: '', top: '', found: false };
  const [bg, overlay] = await Promise.all([
    basemap(view).catch((e) => (console.error('basemap', e), { svg: '', places: [] })),
    geo.base ? atlasOverlay(view, geo.base, r.version, geo.id ?? null, !geo.companyFields).catch((e) => (console.error('atlas', e), none)) : none,
  ]);
  let dot = COLORS.accent;
  if (geo.hc) dot = COLORS.hc[String(geo.hc).toUpperCase()] ?? COLORS.hcFallback;
  else if (geo.category) dot = COLORS.facility[geo.category] ?? COLORS.facility.other;
  else if (geo.medium) dot = COLORS.pipe[geo.medium] ?? COLORS.pipeFallback;
  else if (geo.vessel) dot = COLORS.vessel[geo.vessel.c] ?? COLORS.ink;

  const country = outline ? `<path d="${outlinePath(view, outline)}" fill="${COLORS.accent}" fill-opacity="0.07" stroke="${COLORS.accent}" stroke-width="3.5" stroke-linejoin="round"/>` : '';
  let mark = '';
  // the place names keep clear of the shared thing
  const [cx0, cy0] = toImage(view, bbox[0], bbox[3]);
  const [cx1, cy1] = toImage(view, bbox[2], bbox[1]);
  const avoid = outline ? [] : [[Math.min(cx0, cx1) - 36, Math.min(cy0, cy1) - 36, Math.max(cx0, cx1) + 36, Math.max(cy0, cy1) + 36]];
  if (geo.companyFields?.length) mark = companyBubbles(view, geo.companyFields, mapZoom(view));
  if (geo.vessel) {
    const [x, y] = toImage(view, geo.vessel.lon, geo.vessel.lat);
    mark = shipMarker(x, y, dot, geo.vessel.hdg ?? geo.vessel.cog);
  } else if (geo.id && !overlay.found) {
    // not in the tiles at this zoom: a marker in the middle of its box
    const [x, y] = toImage(view, (bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2);
    mark = marker(x, y, dot);
  }
  const svg = composeSvg({
    overlay: bg.svg + country + overlay.base + placeLabels(bg.places, mapZoom(view), avoid) + overlay.top + mark,
    kicker: d.card?.kicker ?? '',
    title: d.card?.name ?? d.title,
    line: d.card?.line ?? '',
    dot,
  });

  ready ??= initWasm(resvgWasm);
  await ready;
  if (!fonts.buffers) {
    fonts.buffers = await Promise.all(
      ['inter-400', 'inter-700'].map(async (n) => new Uint8Array(await (await env.ASSETS.fetch(new URL(`/share/${n}.ttf`, origin))).arrayBuffer())),
    );
  }
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: W }, font: { fontBuffers: fonts.buffers, loadSystemFonts: false, defaultFontFamily: 'Inter' } }).render().asPng();
  return png;
}

export async function onRequestGet(context) {
  const { request, env, waitUntil } = context;
  const url = new URL(request.url);
  const fallback = () => Response.redirect(`${url.origin}/og.png`, 302);
  const target = previewTarget(url.searchParams);
  if (!target) return fallback();

  const cache = caches.default;
  // the version the data has now, not the one the address claims (a made-up one would draw the picture again)
  const version = await versionOf(target, { dataUrl: env.DATA_URL, getText }).catch(() => url.searchParams.get('v'));
  const key = new Request(cacheKey(url.origin, 'share-image/1', target, version));
  try {
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {
    /* no cache (*.pages.dev) */
  }
  let png = null;
  try {
    png = await render(target, env, url.origin);
  } catch (e) {
    console.error('share-image', url.search, e?.stack ?? e);
  }
  if (!png) return fallback();
  const res = new Response(/** @type {any} */ (png), {
    headers: {
      'content-type': 'image/png',
      'cache-control': `public, max-age=${WEEK}`,
      'x-image-size': `${W}x${H}`,
    },
  });
  waitUntil(cache.put(key, res.clone()).catch(() => undefined));
  return res;
}
