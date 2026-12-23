#!/usr/bin/env node
/**
 * Publishes the app's data to Cloudflare R2 (S3 API) and keeps the source snapshots there.
 *
 * Bucket layout
 *   current.json               { version, base, publishedAt } – the only file the app reads first (no-cache)
 *   v<version>/…               what the app downloads, one folder per build (immutable, cached for a year):
 *                              tiles/** (pmtiles, lookups, index.json), <region>/fields/*.json, summary.json,
 *                              companies.json, countries.json, countries.geojson, trade.json, history.json,
 *                              manifest.json
 *   snapshot/…                 the latest accepted public/data (region GeoJSON, extra layers, manifest …) –
 *                              the monthly refresh pulls it so sanity checks compare against what is live
 *                              and a source that fails keeps its previous data
 *   live/ais/vessels.json,     live tanker positions (scripts/fetch-ais.mjs) – rewritten by each run of
 *   live/ais/tracks.json       .github/workflows/ais.yml, outside the versioned data (short cache)
 *   inputs/…                   files provided by hand that cannot be downloaded automatically, pulled
 *                              into .cache/ (e.g. inputs/ei/EI-Stats-Review-ALL-data-2026.xlsx → .cache/ei/)
 *
 * Commands
 *   node scripts/r2.mjs publish [--dry-run]    upload v<version>/ + snapshot/, then current.json; then delete from
 *                                              snapshot/ what its source no longer has
 *   node scripts/r2.mjs pull                   download snapshot/ into public/data (each source as a whole) and
 *                                              inputs/ into .cache
 *   node scripts/r2.mjs prune [--keep 3]       delete all but the newest version folders
 *   node scripts/r2.mjs pull-live | push-live  live/ais/* ⇄ public/data/ais (previous run in, new run out)
 *
 * Configuration (environment; in GitHub: repository secrets/variables)
 *   R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
 * `--local <dir>` uses a folder as the bucket instead (for testing without credentials).
 *
 * JSON/GeoJSON is stored gzip-compressed with Content-Encoding: gzip (browsers decompress it); the
 * .pmtiles archives are stored as they are – their tiles are already compressed and are read in ranges.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { makeLog } from './lib.mjs';
import { ALL_SOURCES, SOURCES } from './sources.mjs';

const log = makeLog('r2');
const DATA = path.resolve('public/data');
const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (name) => argv.includes(name);
const opt = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);

// ---- storage backends ----------------------------------------------------------------------

async function r2() {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  const missing = Object.entries({ R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`missing ${missing.join(', ')} – see the header of scripts/r2.mjs`);
  const { AwsClient } = await import('aws4fetch');
  const client = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: 's3', region: 'auto' });
  const base = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`;
  const call = async (method, key, init = {}) => {
    for (let i = 1; ; i++) {
      const r = await client.fetch(`${base}/${key.split('/').map(encodeURIComponent).join('/')}${init.query ?? ''}`, { method, body: init.body, headers: init.headers });
      if (r.ok || r.status === 404) return r;
      if (i >= 4 || r.status < 500) throw new Error(`${method} ${key}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      await new Promise((res) => setTimeout(res, 1000 * i));
    }
  };
  return {
    name: `r2://${R2_BUCKET}`,
    async put(key, body, headers) {
      await call('PUT', key, { body, headers });
    },
    async get(key) {
      const r = await call('GET', key);
      return r.status === 404 ? null : Buffer.from(await r.arrayBuffer());
    },
    async list(prefix, delimiter) {
      const keys = [], prefixes = [];
      let token;
      do {
        const q = new URLSearchParams({ 'list-type': '2', prefix, ...(delimiter ? { delimiter } : {}), ...(token ? { 'continuation-token': token } : {}) });
        const xml = await (await call('GET', '', { query: `?${q}` })).text();
        keys.push(...[...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => decodeXml(m[1])));
        prefixes.push(...[...xml.matchAll(/<CommonPrefixes><Prefix>([^<]+)<\/Prefix><\/CommonPrefixes>/g)].map((m) => decodeXml(m[1])));
        token = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1];
      } while (token);
      return { keys, prefixes };
    },
    async del(key) {
      await call('DELETE', key);
    },
  };
}
const decodeXml = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");

/** Same interface on a local folder (objects as plain files, metadata in <key>.meta.json). */
function localStore(dir) {
  return {
    name: dir,
    async put(key, body, headers) {
      const p = path.join(dir, key);
      await mkdir(path.dirname(p), { recursive: true });
      // the local copy stays uncompressed so a plain static server can serve it
      const enc = headers['Content-Encoding'];
      await writeFile(p, enc === 'gzip' ? (await import('node:zlib')).gunzipSync(body) : body);
    },
    async get(key) {
      const p = path.join(dir, key);
      return existsSync(p) ? readFile(p) : null;
    },
    async list(prefix, delimiter) {
      const all = (existsSync(dir) ? await walk(dir) : []).filter((k) => k.startsWith(prefix));
      const folder = (k) => k.slice(0, k.indexOf(delimiter, prefix.length) + 1);
      return delimiter
        ? { keys: all.filter((k) => !folder(k)), prefixes: [...new Set(all.map(folder).filter(Boolean))] }
        : { keys: all, prefixes: [] };
    },
    async del(key) {
      await rm(path.join(dir, key), { force: true });
    },
  };
}

const openStore = () => (opt('--local') ? localStore(path.resolve(opt('--local'))) : r2());

// ---- helpers -------------------------------------------------------------------------------

async function walk(dir, base = dir, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

const TYPES = { '.json': 'application/json', '.geojson': 'application/geo+json', '.pmtiles': 'application/vnd.pmtiles' };
function objectFor(rel, buf, { immutable }) {
  const ext = path.extname(rel);
  const headers = {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
  };
  if (ext === '.json' || ext === '.geojson') {
    headers['Content-Encoding'] = 'gzip';
    return { body: gzipSync(buf, { level: 9 }), headers };
  }
  return { body: buf, headers };
}

/** Files of public/data the app reads (everything else is only needed to rebuild). */
const APP_FILE = (rel) =>
  rel.startsWith('tiles/') ||
  /^[a-z-]+\/fields\/[^/]+\.json$/.test(rel) ||
  /^[a-z-]+\/(summary|companies)\.json$/.test(rel) ||
  /^(countries\.json|countries\.geojson|trade\.json|history\.json|manifest\.json)$/.test(rel);

/** The source a file of public/data comes from, and the output (folder or file) it is in; null for the manifest etc. */
function originOf(rel) {
  for (const source of Object.values(ALL_SOURCES)) {
    const out = source.outputs.find((o) => rel === o || rel.startsWith(`${o}/`));
    if (out) return { source, out };
  }
  return null;
}

async function pool(items, n, fn) {
  let i = 0, done = 0;
  const total = items.length;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
      if (++done % 1000 === 0) log(`${done}/${total}`);
    }
  }));
}

// ---- commands ------------------------------------------------------------------------------

async function publish() {
  const indexFile = path.join(DATA, 'tiles', 'index.json');
  if (!existsSync(indexFile)) throw new Error('public/data/tiles is missing – run npm run data:tiles first');
  const { version } = JSON.parse(await readFile(indexFile, 'utf8'));
  const store = flag('--dry-run') ? null : await openStore();
  const files = (await walk(DATA)).filter((rel) => !rel.startsWith('.') && !rel.includes('/.'));
  const appFiles = files.filter(APP_FILE);
  const snapshotFiles = files.filter((rel) => !rel.startsWith('tiles/') && !rel.startsWith('ais/'));
  let bytes = 0;
  for (const rel of appFiles) bytes += (await stat(path.join(DATA, rel))).size;
  log(`version ${version}: ${appFiles.length} app files (${(bytes / 1e6).toFixed(0)} MB before compression), ${snapshotFiles.length} snapshot files → ${store?.name ?? 'dry run'}`);
  if (!store) return;

  const prefix = `v${version}`;
  await pool(appFiles, 16, async (rel) => {
    const { body, headers } = objectFor(rel, await readFile(path.join(DATA, rel)), { immutable: true });
    await store.put(`${prefix}/${rel}`, body, headers);
  });
  log(`uploaded ${prefix}/`);
  if (!flag('--no-snapshot')) {
    await pool(snapshotFiles, 16, async (rel) => {
      const { body, headers } = objectFor(rel, await readFile(path.join(DATA, rel)), { immutable: false });
      await store.put(`snapshot/${rel}`, body, { ...headers, 'Cache-Control': 'no-store' });
    });
    log('uploaded snapshot/');
  }
  // last: switch the app to the new version
  const current = { version, base: prefix, publishedAt: new Date().toISOString() };
  await store.put('current.json', Buffer.from(JSON.stringify(current)), { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, max-age=0' });
  log(`current.json → ${prefix}`);
  if (!flag('--no-snapshot')) await dropStale(store, new Set(snapshotFiles));
}

/**
 * Deletes from snapshot/ what is no longer in public/data: files a source stopped writing (a field that is gone) and
 * sources that were removed – the next refresh would bring them back. A source with nothing here at all is kept: this
 * checkout does not have it, which does not mean that it is gone.
 */
async function dropStale(store, local) {
  const here = new Set([...local].map((rel) => originOf(rel)?.out));
  const stale = (await store.list('snapshot/')).keys.filter((key) => {
    const rel = key.slice('snapshot/'.length);
    if (local.has(rel)) return false;
    const origin = originOf(rel);
    return !origin || !SOURCES[origin.source.id] || here.has(origin.out);
  });
  await pool(stale, 16, (key) => store.del(key));
  if (stale.length) log(`deleted ${stale.length} outdated files from snapshot/: ${stale.slice(0, 5).join(', ')}${stale.length > 5 ? ' …' : ''}`);
}

async function pull() {
  const store = await openStore();
  const inputs = (await store.list('inputs/')).keys.filter((k) => !k.endsWith('/'));
  for (const key of inputs) {
    const p = path.resolve('.cache', key.slice('inputs/'.length));
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, await store.get(key));
  }
  if (inputs.length) log(`pulled ${inputs.length} hand-provided input(s): ${inputs.join(', ')}`);
  // a source that was switched off or removed in sources.mjs does not come back (manifest etc. belong to none, but have no folder)
  const keys = (await store.list('snapshot/')).keys.filter((key) => {
    const rel = key.slice('snapshot/'.length);
    const origin = originOf(rel);
    return origin ? SOURCES[origin.source.id] : !rel.includes('/');
  });
  if (!keys.length) return log('no snapshot in the bucket yet – keeping the snapshots in public/data');
  await pool(keys, 16, async (key) => {
    const buf = await store.get(key);
    if (!buf) return;
    const p = path.join(DATA, key.slice('snapshot/'.length));
    await mkdir(path.dirname(p), { recursive: true });
    // fetch() does not decompress S3 GETs made with aws4fetch → gunzip when needed
    await writeFile(p, buf[0] === 0x1f && buf[1] === 0x8b ? (await import('node:zlib')).gunzipSync(buf) : buf);
  });
  log(`pulled ${keys.length} snapshot files into public/data`);
  // the committed (older) copy of a source can have files the live one no longer has
  const live = new Set(keys.map((key) => key.slice('snapshot/'.length)));
  const inBucket = new Set([...live].map((rel) => originOf(rel)?.out).filter(Boolean));
  const stale = (await walk(DATA)).filter((rel) => !live.has(rel) && inBucket.has(originOf(rel)?.out));
  await pool(stale, 16, (rel) => rm(path.join(DATA, rel)));
  if (stale.length) log(`removed ${stale.length} files the live snapshot no longer has`);
}

async function prune() {
  const keep = Number(opt('--keep', 3));
  const store = await openStore();
  const current = JSON.parse((await store.get('current.json'))?.toString() ?? '{}');
  const { prefixes } = await store.list('v', '/');
  const versions = prefixes.map((p) => p.replace(/\/$/, '')).sort().reverse();
  const drop = versions.slice(keep).filter((v) => v !== current.base);
  for (const v of drop) {
    const { keys } = await store.list(`${v}/`);
    await pool(keys, 16, (k) => store.del(k));
    log(`deleted ${v} (${keys.length} objects)`);
  }
  log(`kept ${versions.slice(0, keep).join(', ') || '–'}`);
}

const LIVE_FILES = ['ais/vessels.json', 'ais/tracks.json'];

async function pullLive() {
  const store = await openStore();
  for (const rel of LIVE_FILES) {
    const buf = await store.get(`live/${rel}`);
    if (!buf) continue;
    const p = path.join(DATA, rel);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, buf[0] === 0x1f && buf[1] === 0x8b ? (await import('node:zlib')).gunzipSync(buf) : buf);
    log(`pulled live/${rel}`);
  }
}

async function pushLive() {
  const store = await openStore();
  // tracks first: the app reads vessels.json and fetches tracks.json only when needed
  for (const rel of [...LIVE_FILES].reverse()) {
    const p = path.join(DATA, rel);
    if (!existsSync(p)) continue;
    const { body, headers } = objectFor(rel, await readFile(p), { immutable: false });
    await store.put(`live/${rel}`, body, { ...headers, 'Cache-Control': 'public, max-age=120' });
    log(`uploaded live/${rel} (${(body.length / 1e3).toFixed(0)} kB compressed)`);
  }
}

const COMMANDS = { publish, pull, prune, 'pull-live': pullLive, 'push-live': pushLive };
if (!COMMANDS[cmd]) {
  console.error('usage: node scripts/r2.mjs publish [--dry-run] [--no-snapshot] | pull | prune [--keep 3] | pull-live | push-live  [--local <dir>]');
  process.exit(2);
}
COMMANDS[cmd]().catch((e) => {
  console.error(`[r2] ${e.message}`);
  process.exit(1);
});
