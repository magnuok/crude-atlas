import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { applyPosition, applyStatic, build, createState, snapshot } from '../scripts/fetch-ais.mjs';

const T0 = 1_800_000_000;
const MMSI = 257000001;

/** One run of the collector as the workflow does it: start from the previous output, take one report per ship, write. */
function run(prev, ts, lon, lat) {
  const state = createState(prev?.vessels ? { vessels: prev.vessels } : null, prev?.tracks ? { tracks: prev.tracks } : null);
  applyStatic(state, MMSI, { name: 'NAVION TEST', type: 80, length: 270, ts }, null);
  applyPosition(state, MMSI, { lon, lat, sog: 12, cog: 10, ts, src: 'barentswatch' }, null);
  // the files are JSON: what the next run reads back
  return JSON.parse(JSON.stringify(snapshot(state, ts + 60)));
}

test('tracks build up from one report per run (BarentsWatch: the latest position only)', () => {
  const r1 = run(null, T0, 2.0, 60.0);
  assert.equal(r1.vessels.length, 1);
  const r2 = run(r1, T0 + 4 * 3600, 2.5, 60.8);
  const r3 = run(r2, T0 + 8 * 3600, 3.0, 61.6);
  assert.deepEqual(r3.tracks[MMSI], [[2, 60, T0], [2.5, 60.8, T0 + 4 * 3600], [3, 61.6, T0 + 8 * 3600]]);
});

test('track points older than 48 h drop out', () => {
  let r = run(null, T0, 2.0, 60.0);
  r = run(r, T0 + 30 * 3600, 2.5, 60.8);
  r = run(r, T0 + 50 * 3600, 3.0, 61.6);
  assert.deepEqual(r.tracks[MMSI].map((p) => p[2]), [T0 + 30 * 3600, T0 + 50 * 3600]);
});

/** One run against BarentsWatch answering with `answer`, from a previous run's file. → that file afterwards */
async function runWith(t, answer) {
  const out = await mkdtemp(path.join(tmpdir(), 'ais-'));
  const file = path.join(out, 'vessels.json');
  await writeFile(file, JSON.stringify({ generatedAt: '2026-01-01T00:00:00.000Z', vessels: [] }));
  t.mock.method(globalThis, 'fetch', answer);
  t.mock.method(console, 'log', () => {});
  const env = { ...process.env };
  delete process.env.AISSTREAM_API_KEY;
  Object.assign(process.env, { BARENTSWATCH_CLIENT_ID: 'id', BARENTSWATCH_CLIENT_SECRET: 'secret' });
  let error = null;
  try {
    await build({ out, dataRoot: path.join(out, 'none') });
  } catch (e) {
    error = e;
  } finally {
    process.env = env;
  }
  return { error, file: JSON.parse(await readFile(file, 'utf8')) };
}

test('no feed delivered: the run fails and the previous file keeps its time', async (t) => {
  const { error, file } = await runWith(t, async () => new Response('no', { status: 403 }));
  assert.match(error?.message ?? 'no error', /no AIS reports.*BarentsWatch token: HTTP 403/);
  assert.equal(file.generatedAt, '2026-01-01T00:00:00.000Z');
});

test('a feed that answers without a single ship is no delivery either', async (t) => {
  const { error, file } = await runWith(t, async (url) => Response.json(/token/.test(url) ? { access_token: 'x' } : []));
  assert.match(error?.message ?? 'no error', /no AIS reports/);
  assert.equal(file.generatedAt, '2026-01-01T00:00:00.000Z');
});

test('a feed that delivers: a new file with a new time', async (t) => {
  const ship = { mmsi: MMSI, name: 'NAVION TEST', shipType: 80, shipLength: 270, latitude: 60, longitude: 2, speedOverGround: 12, msgtime: new Date().toISOString() };
  const { error, file } = await runWith(t, async (url) => Response.json(/token/.test(url) ? { access_token: 'x' } : [ship]));
  assert.equal(error, null);
  assert.equal(file.vessels.length, 1);
  assert.notEqual(file.generatedAt, '2026-01-01T00:00:00.000Z');
});
