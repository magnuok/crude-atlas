import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LENSES, LENS_CHIPS, LENS_DEFAULTS, changedCount, isOn, layerCount, resolveLayers, setToggle, normalizeLens } from '../shared/lensCore.ts';

const base = {
  lens: 'oilgas',
  extra: {},
  mode: 'regions',
  visible: {},
  fieldColor: 'hc',
  world: { countries: false, flows: false, metric: 'balance', fuel: 'total', allFlows: false },
  tankers: { on: false, cats: {}, tracks: false },
};

test('lens defaults', () => {
  assert.deepEqual(LENS_DEFAULTS.oilgas, ['fields', 'discoveries', 'facilities', 'pipelines', 'wells']);
  assert.deepEqual(LENS_DEFAULTS.energy, ['countries', 'flows', 'ships']);
  assert.deepEqual(LENS_DEFAULTS.emissions, ['flaring', 'emissions', 'storage', 'fields']);
  assert.deepEqual(LENSES.filter((l) => LENS_DEFAULTS[l.id].includes('storage')).map((l) => l.id), ['emissions'], 'CO₂ storage starts switched on in Emissions only');
  assert.ok(isOn('oilgas', {}, 'pipelines'));
  assert.ok(!isOn('oilgas', {}, 'ships'));
});

test('History is a view of its own in the rail, not a chip', () => {
  assert.deepEqual(LENS_CHIPS.map((l) => l.id), ['oilgas', 'energy', 'emissions']);
  assert.ok(LENSES.some((l) => l.id === 'history'), 'still a lens: Layers names it');
});

test('the map buttons say what the map shows', () => {
  assert.deepEqual(LENS_CHIPS.map((l) => l.label), ['Fields & infrastructure', 'Countries & trade', 'Emissions']);
});

test('an addition survives a lens switch', () => {
  const extra = setToggle('oilgas', {}, 'ships', true);
  assert.deepEqual(extra, { ships: true });
  assert.ok(isOn('energy', extra, 'ships'));
  assert.ok(isOn('history', extra, 'ships'));
  assert.equal(changedCount('oilgas', extra), 1);
  // on Energy & trade ships are on by default: the override changes nothing there
  assert.equal(changedCount('energy', extra), 0);
});

test('an override equal to the default is dropped', () => {
  const off = setToggle('oilgas', {}, 'pipelines', false);
  assert.deepEqual(off, { pipelines: false });
  assert.deepEqual(setToggle('oilgas', off, 'pipelines', true), {});
  assert.equal(changedCount('oilgas', {}), 0);
});

test('map mode follows what is on', () => {
  assert.equal(resolveLayers({ ...base, lens: 'oilgas' }).mode, 'regions');
  assert.equal(resolveLayers({ ...base, lens: 'energy' }).mode, 'world');
  assert.equal(resolveLayers({ ...base, lens: 'energy', extra: { fields: true } }).mode, 'both');
  assert.equal(resolveLayers({ ...base, lens: 'oilgas', extra: { countries: true } }).mode, 'both');
});

test('merged switches expand to map layers', () => {
  const r = resolveLayers({ ...base, lens: 'oilgas' });
  assert.equal(r.visible.fields, true);
  assert.equal(r.visible.bubbles, true);
  assert.equal(r.visible.discoveries, true);
  assert.equal(r.visible.facilities && r.visible.downstream && r.visible.subsea && r.visible.density, true);
  assert.equal(r.visible.wellbores, true);
  assert.equal(r.visible.licences || r.visible.grid, false);
  assert.equal(r.tankers.on, false);
  assert.equal(r.world.countries, false);
  const e = resolveLayers({ ...base, lens: 'energy' });
  assert.equal(e.tankers.on, true);
  assert.equal(e.world.countries && e.world.flows, true);
  // discoveries go with fields
  const noFields = resolveLayers({ ...base, lens: 'oilgas', extra: { fields: false } });
  assert.equal(noFields.visible.discoveries, false);
});

test('field colour comes from the lens', () => {
  assert.equal(resolveLayers({ ...base, lens: 'oilgas' }).fieldColor, 'hc');
  const em = resolveLayers({ ...base, lens: 'emissions' });
  assert.equal(em.fieldColor, 'faint');
  assert.equal(em.visible.bubbles, false);
});

test('unknown or missing lens falls back to Oil & gas', () => {
  assert.equal(normalizeLens(undefined), 'oilgas');
  assert.equal(normalizeLens('xyz'), 'oilgas');
  assert.equal(normalizeLens('energy'), 'energy');
  assert.equal(resolveLayers({ ...base, lens: undefined, extra: undefined }).visible.fields, true);
});

test('layerCount: how many of each layer the data holds; ships from the live file', () => {
  const counts = { fields: 11853, discoveries: 627, facilities: 28870, pipelines: 20418, wellbores: 92302, licences: 916, flares: 10731, emissions: 1220 };
  assert.equal(layerCount('fields', counts, null), '11,853');
  assert.equal(layerCount('wells', counts, null), '92,302');
  assert.equal(layerCount('flaring', counts, null), '10,731');
  assert.equal(layerCount('emissions', counts, null), '1,220');
  assert.equal(layerCount('ships', counts, 171), '171');
  assert.equal(layerCount('ships', counts, null), null, 'the AIS file not loaded');
  assert.equal(layerCount('countries', counts, null), null, 'no count for the world layers');
  assert.equal(layerCount('fields', undefined, null), null, 'an index from before the counts');
  assert.equal(layerCount('licences', { fields: 1 }, null), null);
});

test('CO₂ storage is a layer of its own: on in Emissions, added to another view it is drawn there', () => {
  assert.equal(resolveLayers({ ...base, lens: 'emissions' }).visible.storage, true);
  assert.equal(resolveLayers({ ...base, lens: 'oilgas' }).visible.storage, false);
  const energy = resolveLayers({ ...base, lens: 'energy', extra: { storage: true } });
  assert.equal(energy.visible.storage, true);
  assert.equal(energy.mode, 'both', 'drawn together with the countries');
  assert.equal(layerCount('storage', { storage: 73 }, null), '73');
});
