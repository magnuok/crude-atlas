import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { reusable, savedCopy } from './lib.mjs';

const HOUR = 1 / 24;
/** a saved copy `days` old, or none */
function setUp(t, days = null) {
  const dir = mkdtempSync(path.join(tmpdir(), 'saved-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'sub', 'a.txt');
  if (days == null) return file;
  const f = path.join(dir, 'a.txt');
  writeFileSync(f, 'old');
  const when = new Date(Date.now() - days * 864e5);
  utimesSync(f, when, when);
  return f;
}
const refresh = (t) => { process.env.DATA_FRESH = '1'; t.after(() => { delete process.env.DATA_FRESH; }); };
const load = async () => Buffer.from('new');
const fail = async () => { throw new Error('no network'); };

test('a saved copy is used until it is too old', async (t) => {
  assert.equal(String(await savedCopy(setUp(t, 3), 7, fail)), 'old');
  const old = setUp(t, 8);
  assert.equal(String(await savedCopy(old, 7, load)), 'new');
  assert.equal(readFileSync(old, 'utf8'), 'new', 'saved for the next time');
  assert.equal(String(await savedCopy(setUp(t), 7, load)), 'new', 'none yet: the folder is made');
});

test('the data refresh downloads everything again, once a run', async (t) => {
  refresh(t);
  assert.equal(String(await savedCopy(setUp(t, 3), 7, load)), 'new');
  assert.equal(reusable(setUp(t, HOUR / 2), 7), true, 'the region before used it in the same run');
  assert.equal(reusable(setUp(t, 400), Infinity), true, 'an edition that never changes');
});

test('a failed download falls back on a copy that is not too old, and says so', async (t) => {
  refresh(t);
  const said = [];
  assert.equal(String(await savedCopy(setUp(t, 3), 7, fail, (m) => said.push(m))), 'old');
  assert.match(said.join(' '), /WARNING.*a\.txt.*no network.*3 days/);
  await assert.rejects(savedCopy(setUp(t, 8), 7, fail), /no network/);
  await assert.rejects(savedCopy(setUp(t), 7, fail), /no network/);
});

test('every source decides through reusable() or savedCopy(): no age of a file read elsewhere', () => {
  const dir = new URL('.', import.meta.url);
  const own = readdirSync(dir).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs') && f !== 'lib.mjs' && /mtimeMs/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(own, []);
  assert.match(readFileSync(new URL('../.github/workflows/data-refresh.yml', dir), 'utf8'), /DATA_FRESH: '?1/);
});
