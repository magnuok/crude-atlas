#!/usr/bin/env node
/**
 * Publishes the app's data to Cloudflare R2 (S3 API) and keeps the source snapshots there.
 *
 * Bucket layout
 *   current.json               { version, base, publishedAt } – the only file the app reads first (no-cache)
 *   v<version>/…               what the app downloads, one folder per build (immutable, cached for a year):
 *                              tiles/** (pmtiles, lookups, index.json), <region>/fields/*.json, summary.json,
 *                              companies.json, countries.json, countries.geojson, trade.json, history.json,
 *                              prices.json, country-emissions.json, manifest.json
 *     snapshot.tar.gz          in the same folder: the source snapshots the version was made from (region GeoJSON, extra
 *                              layers, manifest …). The next refresh starts from it, so sanity checks compare against
 *                              what is live and a source that fails keeps its previous data
 *   live/ais/vessels.json,     live tanker positions (scripts/fetch-ais.mjs) – rewritten by each run of
 *   live/ais/tracks.json       .github/workflows/ais.yml, outside the versioned data (short cache)
 *   live/prices.json           the last year's oil and gas prices (scripts/fetch-live-prices.mjs, .github/workflows/prices.yml)
 *   inputs/…                   files provided by hand that cannot be downloaded automatically, pulled
 *                              into .cache/ (e.g. inputs/ei/EI-Stats-Review-ALL-data-2026.xlsx → .cache/ei/)
 *
 * Commands
 *   node scripts/r2.mjs publish [--dry-run]    upload v<version>/, then switch current.json to it
 *   node scripts/r2.mjs pull                   the live version's snapshots into public/data (each source as a whole) and
 *                                              inputs/ into .cache. Needs no keys: without them it reads the published
 *                                              data at DATA_URL (default: crudeatlas.app's), which has no inputs/
 *   node scripts/r2.mjs prune [--keep 3]       delete all but the newest version folders
 *   node scripts/r2.mjs pull-live | push-live [ais | prices]   live/ais/* ⇄ public/data/ais (the default), or
 *                                              live/prices.json ⇄ public/data/live (previous run in, new run out)
 *
 * Configuration (environment; in GitHub: repository secrets/variables)
 *   R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
 * `--local <dir>` uses a folder as the bucket instead (for testing without credentials).
 *
 * JSON/GeoJSON is stored gzip-compressed with Content-Encoding: gzip (browsers decompress it); the
 * .pmtiles archives are stored as they are – their tiles are already compressed and are read in ranges.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { DEFAULT_DATA } from '../shared/previewData.mjs';
import { fetchRetry, makeLog } from './lib.mjs';
import { SOURCES } from './sources.mjs';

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
  // tried again when the connection drops or the server answers 5xx: a version is some 12,000 calls
  const call = async (method, key, init = {}) => {
    for (let i = 1; ; i++) {
      let r;
      try {
        r = await client.fetch(`${base}/${key.split('/').map(encodeURIComponent).join('/')}${init.query ?? ''}`, { method, body: init.body, headers: init.headers });
      } catch (e) {
        if (i >= 4) throw new Error(`${method} ${key}: ${e.message}${e.cause?.code ? ` (${e.cause.code})` : ''}`, { cause: e });
      }
      if (r?.ok || r?.status === 404) return r;
      if (r && (i >= 4 || r.status < 500)) throw new Error(`${method} ${key}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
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
      await writeFile(p, enc === 'gzip' ? gunzipSync(body) : body);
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

/** The published data as everyone can read it, without keys: only get(). */
function publicStore(url) {
  const root = url.replace(/\/$/, '');
  return {
    name: root,
    async get(key) {
      const r = await fetchRetry(`${root}/${key}`, { cache: 'no-store' });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${root}/${key}: HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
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
  /^(countries\.json|countries\.geojson|trade\.json|history\.json|prices\.json|country-emissions\.json|manifest\.json)$/.test(rel);

/** What a snapshot archive holds: the outputs of every source in use, and what describes them. */
const SNAPSHOT = [...Object.values(SOURCES).flatMap((source) => source.outputs), 'manifest.json', 'check.json'];
const ARCHIVE = 'snapshot.tar.gz';
const WORK = '.cache/snapshot'; // relative: some versions of tar on Windows take the C: of a full path for a host
const tar = (...args) => execFileSync('tar', args, { stdio: ['ignore', 'ignore', 'inherit'] });

const readJson = (buf) => (buf ? JSON.parse((buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString()) : null);
/** current.json: which version is live; null for a new bucket. */
const liveVersion = async (store) => readJson(await store.get('current.json'));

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
  let bytes = 0;
  for (const rel of appFiles) bytes += (await stat(path.join(DATA, rel))).size;
  log(`version ${version}: ${appFiles.length} app files (${(bytes / 1e6).toFixed(0)} MB before compression) → ${store?.name ?? 'dry run'}`);
  if (!store) return;
  await refuseIncomplete(store);

  const prefix = `v${version}`;
  await pool(appFiles, 16, async (rel) => {
    const { body, headers } = objectFor(rel, await readFile(path.join(DATA, rel)), { immutable: true });
    await store.put(`${prefix}/${rel}`, body, headers);
  });
  await mkdir(WORK, { recursive: true });
  try {
    tar('-czf', `${WORK}/${ARCHIVE}`, '-C', 'public/data', ...SNAPSHOT.filter((out) => existsSync(path.join(DATA, out))));
    const archive = await readFile(`${WORK}/${ARCHIVE}`);
    await store.put(`${prefix}/${ARCHIVE}`, archive, { 'Content-Type': 'application/gzip', 'Cache-Control': 'public, max-age=31536000, immutable' });
    log(`uploaded ${prefix}/ (snapshots: ${(archive.length / 1e6).toFixed(0)} MB)`);
  } finally {
    await rm(WORK, { recursive: true, force: true });
  }
  // last: switch the app to the new version
  const current = { version, base: prefix, publishedAt: new Date().toISOString() };
  await store.put('current.json', Buffer.from(JSON.stringify(current)), { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, max-age=0' });
  log(`current.json → ${prefix}`);
}

/** A version is everything: one made from a public/data that lacks a source would take that source off the map. */
async function refuseIncomplete(store) {
  const live = await liveVersion(store);
  const manifest = live && readJson(await store.get(`${live.base}/manifest.json`));
  const missing = Object.values(manifest?.sources ?? {})
    .filter((entry) => entry.fetchedAt && SOURCES[entry.id]?.outputs.some((out) => !existsSync(path.join(DATA, out)))) // no fetchedAt: never built yet
    .map((entry) => entry.id);
  if (missing.length) throw new Error(`public/data lacks ${missing.join(', ')}, which the live data has – run npm run data:pull first`);
}

async function pull() {
  const keyless = !opt('--local') && !process.env.R2_ACCESS_KEY_ID;
  let store = keyless ? publicStore(process.env.DATA_URL || DEFAULT_DATA) : await openStore();
  if (!keyless) await pullInputs(store);
  let live = await liveVersion(store);
  if (!live && !keyless && !opt('--local')) {
    log(`no data at ${store.name} yet – starting from ${DEFAULT_DATA}`);
    store = publicStore(DEFAULT_DATA);
    live = await liveVersion(store);
  }
  if (!live) throw new Error(`no data at ${store.name}`);

  await rm(WORK, { recursive: true, force: true });
  await mkdir(`${WORK}/files`, { recursive: true });
  try {
    const archive = await store.get(`${live.base}/${ARCHIVE}`);
    if (!archive) throw new Error(`${store.name}/${live.base} has no ${ARCHIVE}`);
    await writeFile(`${WORK}/${ARCHIVE}`, archive);
    tar('-xzf', `${WORK}/${ARCHIVE}`, '-C', `${WORK}/files`);
    // each source as a whole: what it no longer has goes. A source that is only here stays, one no longer in use does not come
    const outs = SNAPSHOT.filter((out) => existsSync(path.join(WORK, 'files', out)));
    for (const out of outs) {
      const to = path.join(DATA, out);
      await rm(to, { recursive: true, force: true });
      await mkdir(path.dirname(to), { recursive: true });
      await rename(path.join(WORK, 'files', out), to);
    }
    log(`pulled the snapshots of ${live.version} into public/data: ${outs.join(', ')}`);
  } finally {
    await rm(WORK, { recursive: true, force: true });
  }
}

async function pullInputs(store) {
  const inputs = (await store.list('inputs/')).keys.filter((k) => !k.endsWith('/'));
  for (const key of inputs) {
    const p = path.resolve('.cache', key.slice('inputs/'.length));
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, await store.get(key));
  }
  if (inputs.length) log(`pulled ${inputs.length} hand-provided input(s): ${inputs.join(', ')}`);
}

async function prune() {
  const keep = Number(opt('--keep', 3));
  const store = await openStore();
  const current = (await liveVersion(store)) ?? {};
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

/** The files outside the versions, per job that writes them: the key in the bucket, and where it is in public/data. */
const LIVE_FILES = {
  ais: [['live/ais/vessels.json', 'ais/vessels.json'], ['live/ais/tracks.json', 'ais/tracks.json']],
  // public/data/prices.json is the yearly file, a source like the others
  prices: [['live/prices.json', 'live/prices.json']],
};
function liveFiles() {
  const job = argv[1] && !argv[1].startsWith('--') ? argv[1] : 'ais';
  if (!LIVE_FILES[job]) throw new Error(`no live files "${job}" – ${Object.keys(LIVE_FILES).join(' or ')}`);
  return LIVE_FILES[job];
}

async function pullLive() {
  const files = liveFiles();
  const store = await openStore();
  for (const [key, rel] of files) {
    const buf = await store.get(key);
    if (!buf) continue;
    const p = path.join(DATA, rel);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf);
    log(`pulled ${key}`);
  }
}

async function pushLive() {
  const files = liveFiles();
  const store = await openStore();
  // tracks first: the app reads vessels.json and fetches tracks.json only when needed
  for (const [key, rel] of [...files].reverse()) {
    const p = path.join(DATA, rel);
    if (!existsSync(p)) continue;
    const { body, headers } = objectFor(rel, await readFile(p), { immutable: false });
    await store.put(key, body, { ...headers, 'Cache-Control': 'public, max-age=120' });
    log(`uploaded ${key} (${(body.length / 1e3).toFixed(0)} kB compressed)`);
  }
}

const COMMANDS = { publish, pull, prune, 'pull-live': pullLive, 'push-live': pushLive };
if (!COMMANDS[cmd]) {
  console.error('usage: node scripts/r2.mjs publish [--dry-run] | pull | prune [--keep 3] | pull-live | push-live [ais | prices]  [--local <dir>]');
  process.exit(2);
}
COMMANDS[cmd]().catch((e) => {
  console.error(`[r2] ${e.message}`);
  process.exit(1);
});
