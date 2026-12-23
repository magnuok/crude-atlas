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
    r2: (...args) => execFileSync(process.execPath, [SCRIPT, ...args, '--local', path.join(root, 'bucket')], { cwd: root, encoding: 'utf8' }),
    inBucket: (rel) => existsSync(path.join(root, 'bucket', rel)),
    inData: (rel) => existsSync(path.join(root, 'public/data', rel)),
    text: (rel) => readFileSync(path.join(root, 'public/data', rel), 'utf8'),
  };
}
const TILES = { 'tiles/index.json': '{"version":"20261223T000000"}' };

test('publish: a field its source no longer has leaves the snapshot', (t) => {
  const s = setup(t, {
    data: { ...TILES, 'manifest.json': '{}', 'us/summary.json': '{}', 'us/fields/new.json': '{}' },
    bucket: { 'snapshot/us/summary.json': '{}', 'snapshot/us/fields/old.json': '{}', 'v20261201T000000/us/fields/old.json': '{}' },
  });
  s.r2('publish');
  assert.equal(s.inBucket('snapshot/us/fields/new.json'), true);
  assert.equal(s.inBucket('snapshot/us/fields/old.json'), false);
  assert.equal(s.inBucket('v20261201T000000/us/fields/old.json'), true, 'published versions are left alone');
});

test('publish: a source that is missing here altogether keeps its snapshot', (t) => {
  const s = setup(t, { data: { ...TILES, 'us/summary.json': '{}' }, bucket: { 'snapshot/nfl/summary.json': '{}', 'snapshot/extra/ogim/index.json': '{}' } });
  s.r2('publish');
  assert.equal(s.inBucket('snapshot/nfl/summary.json'), true);
  assert.equal(s.inBucket('snapshot/extra/ogim/index.json'), true);
});

test('publish: what belongs to no source goes', (t) => {
  const s = setup(t, { data: { ...TILES, 'us/summary.json': '{}' }, bucket: { 'snapshot/gone/summary.json': '{}' } });
  s.r2('publish');
  assert.equal(s.inBucket('snapshot/gone/summary.json'), false);
});

test('pull: the committed copy of a source is replaced, not mixed with the live one', (t) => {
  const s = setup(t, {
    data: { 'us/summary.json': 'committed', 'us/fields/old.json': '{}', 'dk/summary.json': 'only here', 'notes.txt': 'mine', ...TILES },
    bucket: { 'snapshot/us/summary.json': 'live', 'snapshot/us/fields/new.json': '{}' },
  });
  s.r2('pull');
  assert.equal(s.text('us/summary.json'), 'live');
  assert.equal(s.inData('us/fields/new.json'), true);
  assert.equal(s.inData('us/fields/old.json'), false);
  assert.equal(s.text('dk/summary.json'), 'only here', 'a source the bucket does not have yet stays');
  assert.equal(s.inData('notes.txt'), true);
  assert.equal(s.inData('tiles/index.json'), true);
});

test('pull: a source that was removed does not come back', (t) => {
  const s = setup(t, { bucket: { 'snapshot/gone/summary.json': '{}', 'snapshot/manifest.json': '{}', 'snapshot/us/summary.json': '{}' } });
  s.r2('pull');
  assert.deepEqual(['gone/summary.json', 'manifest.json', 'us/summary.json'].map(s.inData), [false, true, true]);
});

test('prune keeps the newest versions and the one that is live', (t) => {
  const v = (d) => ({ [`v2026120${d}T000000/manifest.json`]: '{}' });
  const s = setup(t, { bucket: { ...v(1), ...v(2), ...v(3), ...v(4), 'current.json': '{"base":"v20261201T000000"}' } });
  s.r2('prune', '--keep', '2');
  assert.deepEqual([1, 2, 3, 4].map((d) => s.inBucket(`v2026120${d}T000000/manifest.json`)), [true, false, true, true]);
});
