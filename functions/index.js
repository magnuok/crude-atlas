/**
 * Cloudflare Pages Function for "/": link previews for shared links (?id=, ?company=, ?report=, ?where=).
 * A link-preview fetcher (Slack, Teams, Messages, LinkedIn, WhatsApp …) gets the page with the title, description
 * and a map picture (functions/share-image.js) of the field, platform, company, country, basin or tanker the link
 * opens; everyone else gets the page untouched, without any data lookup. The data is read from the published data
 * (env DATA_URL, default https://data.crudeatlas.app) by src/lib/previewData.mjs; the words are in
 * src/lib/previewCore.mjs. The result is cached per URL for an hour.
 * `wrangler pages deploy dist` (deploy.yml) bundles this folder with the site.
 */
import { isPreviewBot, metaTags, previewTarget, targetQuery } from '../src/lib/previewCore.mjs';
import { resolveTarget } from '../src/lib/previewData.mjs';

const TTL = 3600;

/** A data file through Cloudflare's cache (the files of a data version never change). */
async function getText(url, ttl = TTL) {
  const r = await fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

export async function onRequestGet(context) {
  const { request, env, next, waitUntil } = context;
  const url = new URL(request.url);
  const target = previewTarget(url.searchParams);
  if (!target || !isPreviewBot(request.headers.get('user-agent'))) return next();

  let d = null;
  const cache = caches.default;
  // the version in the key: a new deploy never reads tags an older one cached
  const key = new Request(`${url.origin}/__preview/2${url.search}`);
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
        d = { ...r.d, image: r.geo ? `${url.origin}/share-image?${targetQuery(target)}&v=${encodeURIComponent(r.version)}` : null };
        waitUntil(cache.put(key, Response.json(d, { headers: { 'cache-control': `max-age=${TTL}` } })).catch(() => undefined));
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
