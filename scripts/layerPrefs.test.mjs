import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLayerPrefs, saveLayerPrefs } from '../src/app/layerPrefs.ts';

let store;
beforeEach(() => {
  store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
});

test('the app starts in Ink', () => {
  assert.equal(loadLayerPrefs('oilgas').basemap, 'dark');
});

test('the Paper saved while it was the default gives way to Ink, the other settings stay', () => {
  store['ogm.layers'] = JSON.stringify({ basemap: 'light', extra: {}, minProductionKboed: 5 });
  const prefs = loadLayerPrefs('oilgas');
  assert.equal(prefs.basemap, 'dark');
  assert.equal(prefs.minProductionKboed, 5);
});

test('Paper chosen since then is kept', () => {
  saveLayerPrefs({ ...loadLayerPrefs('oilgas'), basemap: 'light' });
  const prefs = loadLayerPrefs('oilgas');
  assert.equal(prefs.basemap, 'light');
  saveLayerPrefs(prefs);
  assert.equal(loadLayerPrefs('oilgas').basemap, 'light');
});
