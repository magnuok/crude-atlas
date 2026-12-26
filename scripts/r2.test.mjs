import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.resolve('scripts/r2.mjs');

/** A checkout (public/data) and a bucket (a folder), with r2.mjs run between them. */
function setup(t, { data = {}, bucket = {} }) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'r2-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (dir, files) => {
    for (const [rel, text] of Object.entries(files)) {
      const p = path.join(root, dir, rel);
      mkdirSync(path.dirname(p), { recursive: true });
      writeFileSync(p, text);
    }
  };
  put('public/data', data);
  put('bucket', bucket);
  return {
    r2: (...args) => execFileSync(process.execPath, [SCRIPT, ...args, ...(args.includes('--local') ? [] : ['--local', path.join(root, 'bucket')])], { cwd: root, encoding: 'utf8', stdio: 'pipe' }),
    bucket: path.join(root, 'bucket'),
    bucketText: (rel) => readFileSync(path.join(root, 'bucket', rel), 'utf8'),
    inBucket: (rel) => existsSync(path.join(root, 'bucket', rel)),
    inData: (rel) => existsSync(path.join(root, 'public/data', rel)),
    text: (rel) => readFileSync(path.join(root, 'public/data', rel), 'utf8'),
  };
}
const TILES = { 'tiles/index.json': '{"version":"20261223T000000"}' };
const LIVE = { 'current.json': '{"version":"20261201T000000","base":"v20261201T000000"}' };
const manifest = (...ids) => JSON.stringify({ sources: Object.fromEntries(ids.map((id) => [id, { id, fetchedAt: '2026-12-01T00:00:00Z' }])) });

test('what publish uploads, pull brings to another checkout', (t) => {
  const a = setup(t, { data: { ...TILES, 'manifest.json': manifest('us'), 'us/summary.json': 'new', 'us/fields/new.json': '{}', 'us/fields.geojson': '{}', 'extra/ogim/index.json': '{}', 'ais/vessels.json': '{}' } });
  a.r2('publish');
  assert.equal(a.inBucket('v20261223T000000/us/fields/new.json'), true);
  assert.equal(a.inBucket('v20261223T000000/us/fields.geojson'), false, 'the app reads tiles');

  const b = setup(t, { data: { ...TILES, 'us/summary.json': 'old', 'us/fields/old.json': '{}', 'dk/summary.json': 'only here', 'notes.txt': 'mine' } });
  b.r2('pull', '--local', a.bucket);
  assert.equal(b.text('us/summary.json'), 'new');
  assert.deepEqual(['us/fields/new.json', 'us/fields.geojson', 'extra/ogim/index.json', 'manifest.json'].map(b.inData), [true, true, true, true]);
  assert.equal(b.inData('us/fields/old.json'), false, 'a source comes as a whole');
  assert.equal(b.text('dk/summary.json'), 'only here', 'a source the bucket does not have stays');
  assert.deepEqual(['notes.txt', 'tiles/index.json', 'ais/vessels.json'].map(b.inData), [true, true, false]);
});

test('publish: the country files are uploaded, the emissions among them', (t) => {
  const s = setup(t, { data: { ...TILES, 'countries.json': '{}', 'country-emissions.json': '{}' } });
  s.r2('publish');
  assert.deepEqual(['countries.json', 'country-emissions.json'].map((f) => s.inBucket(`v20261223T000000/${f}`)), [true, true]);
});

test('publish: refuses when a source of the live data is missing here', (t) => {
  const s = setup(t, { data: { ...TILES, 'uk/summary.json': '{}' }, bucket: { ...LIVE, 'v20261201T000000/manifest.json': manifest('uk', 'us') } });
  assert.throws(() => s.r2('publish'), /lacks us, which the live data has/);
  assert.match(s.bucketText('current.json'), /20261201/);
});

test('publish: a source that is no longer in use, or was never built, may be missing', (t) => {
  const live = JSON.parse(manifest('uk', 'gone'));
  live.sources.dk = { id: 'dk', lastError: { message: 'HTTP 500' } };
  const s = setup(t, { data: { ...TILES, 'uk/summary.json': '{}', 'gone/summary.json': '{}' }, bucket: { ...LIVE, 'v20261201T000000/manifest.json': JSON.stringify(live) } });
  s.r2('publish');
  assert.match(s.bucketText('current.json'), /20261223/);
  const b = setup(t, {});
  b.r2('pull', '--local', s.bucket);
  assert.deepEqual(['uk/summary.json', 'gone/summary.json'].map(b.inData), [true, false]);
});

test('pull: a source no longer in use does not come', (t) => {
  const a = setup(t, { data: { ...TILES, 'manifest.json': '{}', 'us/summary.json': 'live', 'gone/summary.json': '{}' } });
  a.r2('publish');
  const b = setup(t, {});
  b.r2('pull', '--local', a.bucket);
  assert.deepEqual(['us/summary.json', 'gone/summary.json', 'manifest.json'].map(b.inData), [true, false, true]);
});

test('pull: nothing to pull is an error, and leaves the data here alone', (t) => {
  const s = setup(t, { data: { 'us/summary.json': 'here' }, bucket: LIVE });
  assert.throws(() => s.r2('pull'), /has no snapshot\.tar\.gz/);
  assert.equal(s.text('us/summary.json'), 'here');
});

test('prune keeps the newest versions and the one that is live', (t) => {
  const v = (d) => ({ [`v2026120${d}T000000/manifest.json`]: '{}' });
  const s = setup(t, { bucket: { ...v(1), ...v(2), ...v(3), ...v(4), 'current.json': '{"base":"v20261201T000000"}' } });
  s.r2('prune', '--keep', '2');
  assert.deepEqual([1, 2, 3, 4].map((d) => s.inBucket(`v2026120${d}T000000/manifest.json`)), [true, false, true, true]);
});

/** Runs `prune` against a bucket whose connections drop: the first `drops` DELETE calls end without an answer. */
function pruneWithDrops(drops) {
  const stub = `
    const list = (tag, names) => '<R>' + names.map((n) => tag === 'Key' ? '<Key>' + n + '</Key>' : '<CommonPrefixes><Prefix>' + n + '</Prefix></CommonPrefixes>').join('') + '</R>';
    let drops = ${drops};
    globalThis.setTimeout = ((real) => (f, ms, ...a) => real(f, Math.min(ms, 1), ...a))(setTimeout);
    globalThis.fetch = async (req) => {
      const url = new URL(req.url);
      if (req.method === 'DELETE') {
        if (drops-- > 0) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
        console.log('gone ' + url.pathname);
        return new Response(null, { status: 204 });
      }
      const prefix = url.searchParams.get('prefix');
      if (prefix === 'v') return new Response(list('Prefix', ['v1/', 'v2/']));
      if (prefix) return new Response(list('Key', [prefix + 'a.json']));
      return new Response('', { status: 404 });
    };`;
  return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(stub)}`, 'scripts/r2.mjs', 'prune', '--keep', '1'], {
    encoding: 'utf8', env: { ...process.env, R2_ACCOUNT_ID: 'x', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' },
  });
}

test('a connection that drops is tried again, not the end of the run', () => {
  const r = pruneWithDrops(2);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /gone \/b\/v1\/a\.json/);
});

test('a bucket that never answers ends the run, saying which object and why', () => {
  const r = pruneWithDrops(99);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /DELETE v1\/a\.json: fetch failed \(ECONNRESET\)/);
});

test('live files: the tankers and the prices are two jobs, which leave each other’s files alone', (t) => {
  const s = setup(t, { data: { 'prices.json': 'yearly', 'live/prices.json': 'new', 'ais/vessels.json': 'ships' }, bucket: { 'live/prices.json': 'old' } });
  s.r2('push-live');
  assert.deepEqual([s.bucketText('live/ais/vessels.json'), s.bucketText('live/prices.json')], ['ships', 'old']);
  s.r2('push-live', 'prices');
  assert.equal(s.bucketText('live/prices.json'), 'new');

  const b = setup(t, { data: { 'prices.json': 'yearly' } });
  b.r2('pull-live', 'prices', '--local', s.bucket);
  assert.deepEqual([b.text('live/prices.json'), b.text('prices.json'), b.inData('ais/vessels.json')], ['new', 'yearly', false]);
  assert.throws(() => b.r2('pull-live', 'price'), /ais or prices/);
});

test('publish: the yearly prices belong to a version, the live ones do not', (t) => {
  const s = setup(t, { data: { ...TILES, 'prices.json': '{}', 'live/prices.json': '{}' } });
  s.r2('publish');
  assert.deepEqual(['prices.json', 'live/prices.json'].map((f) => s.inBucket(`v20261223T000000/${f}`)), [true, false]);
});
