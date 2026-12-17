import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPosition, applyStatic, createState, snapshot } from '../scripts/fetch-ais.mjs';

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
