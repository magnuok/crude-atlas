/**
 * Cloudflare Pages Function for "/": link previews for shared links (?id=, ?company=, ?report=, ?where=).
 * A link-preview fetcher (Slack, Teams, Messages, LinkedIn, WhatsApp …) gets the page with the title and
 * description of the field, platform, company, country, basin or tanker the link opens; everyone else gets
 * the page untouched, without any data lookup. The data is read from the published data (env DATA_URL,
 * default https://data.crudeatlas.app): the search index for the id, then the region's lookup file for the
 * details – both cut out of the text without parsing the whole file. The result is cached per URL for an hour.
 * The words: src/lib/previewCore.mjs. `wrangler pages deploy dist` (deploy.yml) bundles this folder with the site.
 */
import {
  describeBasin, describeCompany, describeCountry, describeFeature, describeVessel,
  findLookupRecord, findSearchRow, isPreviewBot, metaTags, previewTarget,
} from '../src/lib/previewCore.mjs';

const DEFAULT_DATA = 'https://data.crudeatlas.app';
const TTL = 3600;

/** A data file through Cloudflare's cache (the files of a data version never change). */
async function getText(url, ttl = TTL) {
  const r = await fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

async function dataBase(env) {
  const root = (env.DATA_URL || DEFAULT_DATA).replace(/\/$/, '');
  const cur = JSON.parse(await getText(`${root}/current.json`, 300));
  return { root, base: `${root}/${cur.base}` };
}

/** Title and description for a target, or null when it is not in the data. */
async function describe(target, env) {
  if (target.kind === 'country') return describeCountry(target.country, false);
  if (target.kind === 'report') return describeCountry(target.country, true);
  const { root, base } = await dataBase(env);
  if (target.kind === 'vessel') {
    const file = JSON.parse(await getText(`${root}/live/ais/vessels.json`, 900));
    return describeVessel(file.vessels?.find((v) => v.m === target.mmsi), target.mmsi);
  }
  if (target.kind === 'basin') {
    const file = JSON.parse(await getText(`${base}/tiles/lookup/basins.json`));
    const b = file.basins?.find((x) => x.id === target.id);
    return b ? describeBasin(b) : null;
  }
  // fields, discoveries, licences and companies are in the small index, facilities, pipelines and the rest in the large one
  let row = null;
  for (const name of ['search', 'search-more']) {
    row = findSearchRow(await getText(`${base}/tiles/lookup/${name}.json`), target.id);
    if (row) break;
  }
  if (!row) return null;
  if (target.kind === 'company') return row[2] === 'company' ? describeCompany(row) : null;
  if (row[2] === 'company') return null;
  let props = null;
  try {
    props = findLookupRecord(await getText(`${base}/tiles/lookup/${row[3]}.json`), target.id)?.p ?? null;
  } catch {
    /* the search row alone is enough */
  }
  return describeFeature(row, props);
}

export async function onRequestGet(context) {
  const { request, env, next, waitUntil } = context;
  const url = new URL(request.url);
  const target = previewTarget(url.searchParams);
  if (!target || !isPreviewBot(request.headers.get('user-agent'))) return next();

  let d = null;
  const cache = caches.default;
  const key = new Request(`${url.origin}/__preview${url.search}`);
  try {
    const hit = await cache.match(key);
    if (hit) d = await hit.json();
  } catch {
    /* no cache (*.pages.dev): look it up */
  }
  if (!d) {
    try {
      d = await describe(target, env);
      if (d) waitUntil(cache.put(key, Response.json(d, { headers: { 'cache-control': `max-age=${TTL}` } })).catch(() => undefined));
    } catch {
      /* the data could not be read: the generic card */
    }
  }
  const page = await next();
  if (!d || !(page.headers.get('content-type') ?? '').includes('text/html')) return page;

  const drop = { element: (el) => el.remove() };
  const out = new HTMLRewriter()
    .on('meta[name="description"]', drop)
    .on('meta[property="og:title"]', drop)
    .on('meta[property="og:description"]', drop)
    .on('meta[property="og:url"]', drop)
    .on('meta[name="twitter:title"]', drop)
    .on('meta[name="twitter:description"]', drop)
    .on('link[rel="canonical"]', drop)
    // link previews need an absolute image address
    .on('meta[property="og:image"]', {
      element: (el) => {
        const c = el.getAttribute('content');
        if (c && c.startsWith('/')) el.setAttribute('content', `${url.origin}${c}`);
      },
    })
    .on('title', { element: (el) => el.setInnerContent(`${d.title} · Crude Atlas`) })
    .on('head', { element: (el) => el.append(`  ${metaTags({ ...d, url: url.href })}\n  `, { html: true }) })
    .transform(page);
  const res = new Response(out.body, out);
  res.headers.set('cache-control', 'no-store');
  return res;
}
