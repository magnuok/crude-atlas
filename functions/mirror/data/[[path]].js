/**
 * Cloudflare Pages Function for "/mirror/data/*": the published data (R2, env DATA_URL, default
 * https://data.crudeatlas.app) through the site's own address. The app only uses it when a browser can open the
 * site but gets no answer from the data's address (resolveDataBase in src/config/regions.ts) – so it costs no
 * function calls otherwise. Read-only, and only the files the app reads.
 */
import { DEFAULT_DATA } from '../../../src/lib/previewData.mjs';

const ALLOWED = /^(current\.json|(v\d{8}T\d{6}|live|basemap)\/[\w./+-]+)$/;
const PASS = ['range', 'if-none-match', 'if-match', 'if-modified-since', 'if-range'];

export async function onRequest({ request, env, params }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const path = [params.path ?? []].flat().join('/');
  if (!ALLOWED.test(path) || path.includes('..')) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  for (const h of PASS) if (request.headers.has(h)) headers.set(h, request.headers.get(h));
  const root = (env.DATA_URL || DEFAULT_DATA).replace(/\/$/, '');
  try {
    const r = await fetch(`${root}/${path}${new URL(request.url).search}`, { method: request.method, headers });
    return new Response(r.body, r);
  } catch {
    return new Response('Data not reachable', { status: 502 });
  }
}
