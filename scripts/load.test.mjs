import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoader, fetchRetry, isTransient, keepTrying, loadMap } from '../src/lib/loadCore.mjs';

const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
/** a fetch that answers with `answers` in turn (an Error is thrown), and counts its calls */
function server(...answers) {
  const f = async () => {
    const a = answers[Math.min(f.calls++, answers.length - 1)];
    if (a instanceof Error) throw a;
    return a();
  };
  f.calls = 0;
  return f;
}
const down = new TypeError('Failed to fetch');
const NOW = [0, 0]; // two more tries, without the wait
const loaderOf = (fetch) => createLoader({ fetch, delays: NOW });

test('fetchRetry: tries again when the network drops or the server has a problem, not on a 404', async () => {
  const dropped = server(down, () => json(1, 503), () => json(1));
  assert.equal((await fetchRetry('/a', undefined, { fetch: dropped, delays: NOW })).status, 200);
  assert.equal(dropped.calls, 3);
  const missing = server(() => json(1, 404));
  assert.equal((await fetchRetry('/a', undefined, { fetch: missing, delays: NOW })).status, 404);
  assert.equal(missing.calls, 1);
});

test('loader: one download is shared by everyone who asks', async () => {
  const f = server(() => json({ a: 1 }));
  const load = loaderOf(f);
  assert.deepEqual(await Promise.all([load('/a'), load('/a')]), [{ a: 1 }, { a: 1 }]);
  await load('/a');
  assert.equal(f.calls, 1);
});

test('loader: a failed download is forgotten – the next one asks again', async () => {
  const f = server(down, down, down, () => json('back'));
  const load = loaderOf(f);
  await assert.rejects(load('/a'), /Failed to fetch/);
  assert.equal(await load('/a'), 'back');
});

test('loader: an error answer is a failure too, with its status', async () => {
  const load = loaderOf(server(() => json(null, 404), () => json('there now')));
  await assert.rejects(load('/a'), { status: 404 });
  assert.equal(await load('/a'), 'there now');
});

test('loader: a connection lost in the middle of the file is tried again', async () => {
  const cut = () => ({ ok: true, status: 200, json: async () => { throw down; } });
  assert.equal(await loaderOf(server(cut, () => json('whole')))('/a'), 'whole');
});

test('loader: clear forgets all files, or those under a prefix', async () => {
  const f = server(() => json(1));
  const load = loaderOf(f);
  await load('/no/a'); await load('/uk/a');
  load.clear('/no/');
  await load('/no/a'); await load('/uk/a');
  assert.equal(f.calls, 3);
  load.clear();
  await load('/uk/a');
  assert.equal(f.calls, 4);
});

test('isTransient: a lost connection or a server problem passes; a missing file or a page instead of data does not', () => {
  const http = (status) => Object.assign(new Error('x'), { status });
  assert.deepEqual([down, http(503), http(429)].map(isTransient), [true, true, true]);
  assert.deepEqual([http(404), http(403), new SyntaxError('<!doctype')].map(isTransient), [false, false, false]);
});

/** timers and the window's `online` event, run by hand */
function clock() {
  const c = {
    waits: [], timer: null, online: new Set(),
    env: {
      setTimeout: (f, ms) => { c.waits.push(ms); c.timer = f; return f; },
      clearTimeout: (f) => { if (c.timer === f) c.timer = null; },
      target: { addEventListener: (_, f) => c.online.add(f), removeEventListener: (_, f) => c.online.delete(f) },
    },
    async tick() { const f = c.timer; c.timer = null; f?.(); await settle(); },
  };
  return c;
}
const settle = () => new Promise((r) => setImmediate(r));

test('keepTrying: tries again later until it works, with longer and longer waits', async () => {
  const c = clock();
  let n = 0;
  const got = [], failed = [];
  keepTrying(async () => { if (++n < 4) throw down; return n; }, { done: (v) => got.push(v), failed: (_, again) => failed.push(again) }, c.env);
  await settle();
  await c.tick(); await c.tick(); await c.tick();
  assert.deepEqual(got, [4]);
  assert.deepEqual(failed, [true, true, true]);
  assert.deepEqual(c.waits, [5000, 10000, 20000]);
  assert.equal(c.online.size, 0);
  assert.equal(c.timer, null);
});

test('keepTrying: tries at once when the connection is back', async () => {
  const c = clock();
  let up = false;
  const got = [];
  keepTrying(async () => { if (!up) throw down; return 'ok'; }, { done: (v) => got.push(v) }, c.env);
  await settle();
  up = true;
  for (const f of [...c.online]) f();
  await settle();
  assert.deepEqual(got, ['ok']);
  assert.equal(c.timer, null);
});

test('keepTrying: gives up on a file that is not there', async () => {
  const c = clock();
  const failed = [];
  keepTrying(async () => { throw Object.assign(new Error('x'), { status: 404 }); }, { failed: (_, again) => failed.push(again) }, c.env);
  await settle();
  assert.deepEqual(failed, [false]);
  assert.equal(c.timer, null);
});

test('keepTrying: stopped, it neither reports nor tries again', async () => {
  const c = clock();
  const seen = [];
  const told = { done: () => seen.push('done'), failed: () => seen.push('failed') };
  keepTrying(async () => 1, told, c.env)();
  keepTrying(async () => { throw down; }, told, c.env)();
  await settle();
  const stop = keepTrying(async () => { throw down; }, {}, c.env);
  await settle();
  stop();
  assert.deepEqual(seen, []);
  assert.equal(c.timer, null);
  assert.equal(c.online.size, 0);
});

test('loadMap: what came by id, and the error worth another try', async () => {
  const gone = Object.assign(new Error('gone'), { status: 404 });
  const load = async (id) => { if (id === 'uk') throw down; if (id === 'dk') throw gone; return id.toUpperCase(); };
  assert.deepEqual(await loadMap(['no', 'uk', 'dk'], load), { loaded: { no: 'NO' }, error: down });
  assert.deepEqual(await loadMap(['no', 'dk'], load), { loaded: { no: 'NO' }, error: null });
});
