import test from 'node:test';
import assert from 'node:assert/strict';
import { findDataRoot } from '../src/lib/dataRoot.mjs';
import { onRequest } from '../functions/mirror/data/[[path]].js';

const ok = () => new Response(JSON.stringify({ base: 'v20261222T195735' }));
const rounds = [0, 0];

test('findDataRoot: the data\'s own address first, the mirror when it gives no answer', async () => {
  const seen = [];
  const via = (down) => async (url) => { seen.push(url); if (url.startsWith(down)) throw new TypeError('Failed to fetch'); return ok(); };
  assert.equal((await findDataRoot(['https://data', 'https://site/mirror/data'], { fetch: via('nothing'), rounds })).root, 'https://data');
  assert.deepEqual(seen, ['https://data/current.json']);
  assert.deepEqual(await findDataRoot(['https://data', 'https://site/mirror/data'], { fetch: via('https://data'), rounds }), { root: 'https://site/mirror/data', base: 'v20261222T195735' });
});

test('findDataRoot: a page instead of JSON is no answer; tries again, then gives the first error', async () => {
  let n = 0;
  const get = async (url) => { if (url.startsWith('b')) return new Response('<!doctype html>'); if (++n < 2) throw new TypeError('down'); return ok(); };
  assert.equal((await findDataRoot(['a', 'b'], { fetch: get, rounds })).root, 'a');
  await assert.rejects(findDataRoot(['a', 'b'], { fetch: async () => { throw new TypeError('down'); }, rounds }), /down/);
});

test('findDataRoot: an address that hangs is given up for the next one', async () => {
  const keep = setTimeout(() => {}, 2000); // AbortSignal.timeout alone does not keep node running
  const get = (url, { signal }) => (url.startsWith('b') ? Promise.resolve(ok()) : new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))));
  assert.equal((await findDataRoot(['a', 'b'], { fetch: get, rounds, timeout: 20 })).root, 'b');
  clearTimeout(keep);
});

test('the mirror passes ranges on, and serves only the published data', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => { calls.push([url, init.headers.get('range')]); return new Response('abc', { status: 206, headers: { 'content-range': 'bytes 0-2/9' } }); });
  const ask = (path, init) => onRequest({ request: new Request(`https://site/mirror/data/${path}`, init), env: {}, params: { path: path.split('?')[0].split('/') } });
  const r = await ask('v20261222T195735/tiles/atlas.pmtiles?v=1', { headers: { range: 'bytes=0-2', cookie: 'x' } });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 0-2/9');
  assert.deepEqual(calls, [['https://data.crudeatlas.app/v20261222T195735/tiles/atlas.pmtiles?v=1', 'bytes=0-2']]);
  assert.equal((await ask('snapshot/us/summary.json')).status, 404);
  assert.equal((await ask('current.json', { method: 'POST' })).status, 405);
  assert.equal(calls.length, 1);
});
