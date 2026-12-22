import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fetchRetry } from './lib.mjs';
import { openRemoteSqlite } from './remote-sqlite.mjs';

/** the waits between attempts, without the waiting */
const noWait = (t) => t.mock.method(globalThis, 'setTimeout', (f) => setImmediate(f));

test('fetchRetry: the error says which address failed, and why', async (t) => {
  noWait(t);
  const cause = Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' });
  const f = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed', { cause }); });
  await assert.rejects(fetchRetry('https://x.invalid/a'), (e) => {
    assert.match(e.message, /^https:\/\/x\.invalid\/a: fetch failed/);
    assert.equal(e.cause, cause);
    return true;
  });
  assert.equal(f.mock.callCount(), 3);
});

test('remote SQLite: a range request that loses its connection is tried again', async (t) => {
  noWait(t);
  const f = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed'); });
  await assert.rejects(openRemoteSqlite('https://x.invalid/a.gpkg'), /fetch failed/);
  assert.equal(f.mock.callCount(), 4);
});

/** How many bare fetch() calls a file may have: the retry helpers, and downloads with a retry loop of their own. */
const OWN_RETRY = {
  'lib.mjs': 2, // fetchRetry, getJson
  'fetch-anp.mjs': 1, 'fetch-boem.mjs': 1, 'fetch-cnloer.mjs': 1, // download()
  'fetch-climatetrace.mjs': 1, // get()
  'remote-sqlite.mjs': 1, // range()
  'rrc.mjs': 2, // downloadDump(): a one-time link
};

test('every source downloads with a retry: no bare fetch() elsewhere', () => {
  const dir = new URL('.', import.meta.url);
  const bare = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs'))) {
    const found = [];
    readFileSync(new URL(file, dir), 'utf8').split('\n').forEach((line, i) => {
      if (/(?<![\w.])fetch\(/.test(line) && !/^\s*(\*|\/\/|\/\*)/.test(line)) found.push(`${file}:${i + 1}`);
    });
    if (found.length !== (OWN_RETRY[file] ?? 0)) bare.push(...found);
  }
  assert.deepEqual(bare, []);
});
