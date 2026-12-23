/**
 * Cloudflare Pages Function for "/": link previews for shared links (?id=, ?company=, ?report=, ?where=).
 * A link-preview fetcher (Slack, Teams, Messages, LinkedIn, WhatsApp …) gets the page with the title, description
 * and a map picture (functions/share-image.js) of the field, platform, company, country, basin or tanker the link
 * opens; everyone else gets the page untouched, without any data lookup. The data is read from the published data
 * (env DATA_URL, default https://data.crudeatlas.app) by src/lib/previewData.mjs; the words are in
 * src/lib/previewCore.mjs. The result is cached for an hour per shared thing (cacheKey).
 * Before the tags name the picture it is drawn (see warm()), so a picture that could not be drawn is never named:
 * the fetcher then gets the site's own picture instead of a broken one.
 * `wrangler pages deploy dist` (deploy.yml) bundles this folder with the site.
 */
import { cacheKey, isPreviewBot, metaTags, previewTarget, targetQuery } from '../src/lib/previewCore.mjs';
import { resolveTarget } from '../src/lib/previewData.mjs';

const TTL = 3600;

/** A data file through Cloudflare's cache (the files of a data version never change). */
async function getText(url, ttl = TTL) {
  const r = await fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

/**
 * Draws the picture in a request of its own, so in its own invocation with its own CPU budget, and leaves it in
 * the cache for the fetcher that reads these tags a moment later. True when it is there. On the Workers Free plan
 * the drawing can run past the CPU limit (error 1102, now and then): it is tried once more.
 */
async function warm(src) {
  const until = Date.now() + 7000;
  for (let i = 0; i < 2 && Date.now() < until - 500; i++) {
    try {
      const r = await fetch(src, { redirect: 'manual', signal: AbortSignal.timeout(until - Date.now()) });
      await r.arrayBuffer();
      if (r.status === 200 && (r.headers.get('content-type') ?? '').startsWith('image/')) return true;
      if (r.status >= 300 && r.status < 500) return false; // drawn as /og.png: no use trying again
    } catch {
      /* timed out or cut off: try again */
    }
  }
  return false;
}

export async function onRequestGet(context) {
  const { request, env, next, waitUntil } = context;
  const url = new URL(request.url);
  const target = previewTarget(url.searchParams);
  if (!target || !isPreviewBot(request.headers.get('user-agent'))) return next();

  let d = null;
  const cache = caches.default;
  // the version in the key: a new deploy never reads tags an older one cached
  const key = new Request(cacheKey(url.origin, 'preview/4', target));
  try {
    const hit = await cache.match(key);
    if (hit) d = await hit.json();
  } catch {
    /* no cache (*.pages.dev): look it up */
  }
  if (!d) {
    try {
      const r = await resolveTarget(target, { dataUrl: env.DATA_URL, getText });
      if (r) {
        const image = r.geo ? `${url.origin}/share-image?${targetQuery(target)}&v=${encodeURIComponent(r.version)}` : null;
        const drawn = image ? await warm(image) : false;
        d = { ...r.d, image: drawn ? image : null };
        // without its picture: look again in a few minutes
        const ttl = image && !drawn ? 300 : TTL;
        waitUntil(cache.put(key, Response.json(d, { headers: { 'cache-control': `max-age=${ttl}` } })).catch(() => undefined));
      }
    } catch {
      /* the data could not be read: the generic card */
    }
  }
  const page = await next();
  if (!d || !(page.headers.get('content-type') ?? '').includes('text/html')) return page;

  const drop = { element: (el) => el.remove() };
  let rw = new HTMLRewriter()
    .on('meta[name="description"]', drop)
    .on('meta[property="og:title"]', drop)
    .on('meta[property="og:description"]', drop)
    .on('meta[property="og:url"]', drop)
    .on('meta[name="twitter:title"]', drop)
    .on('meta[name="twitter:description"]', drop)
    .on('link[rel="canonical"]', drop);
  rw = d.image
    ? rw.on('meta[property="og:image"]', drop)
    : // link previews need an absolute image address
      rw.on('meta[property="og:image"]', {
        element: (el) => {
          const c = el.getAttribute('content');
          if (c && c.startsWith('/')) el.setAttribute('content', `${url.origin}${c}`);
        },
      });
  const out = rw
    .on('title', { element: (el) => el.setInnerContent(`${d.title} · Crude Atlas`) })
    .on('head', { element: (el) => el.append(`  ${metaTags({ ...d, url: url.href })}\n  `, { html: true }) })
    .transform(page);
  const res = new Response(out.body, out);
  res.headers.set('cache-control', 'no-store');
  return res;
}
