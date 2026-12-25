import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { curatedIds, gemPins, idAllocator, pinsFor, withoutRegion } from './gemIds.mjs';
import { GEM_REGIONS } from './gem-regions.mjs';

const unit = (ProjectID, name) => ({ ProjectID, name });
const ids = (units, pins) => { const next = idAllocator(units.map((u) => u.ProjectID), pins); return units.map((u) => next(u.ProjectID, u.name)); };

test('ids are the names; a second unit of the same name gets its GEM id', () => {
  assert.deepEqual(ids([unit('L1', 'Raven'), unit('L2', 'Raven'), unit('L3', 'Zohr')], {}), ['raven', 'raven-l2', 'zohr']);
});

test('a pinned unit keeps its id when GEM renames it', () => {
  assert.deepEqual(ids([unit('L1', 'Daqing Complex'), unit('L2', 'Saertu')], { L1: 'daqing' }), ['daqing', 'saertu']);
});

test('another unit never takes a pinned id, wherever it stands in the feed', () => {
  assert.deepEqual(ids([unit('L2', 'Daqing'), unit('L1', 'Daqing')], { L1: 'daqing' }), ['daqing-l2', 'daqing']);
  assert.deepEqual(ids([unit('L2', 'Daqing')], { L1: 'daqing' }), ['daqing']); // the pinned unit is not in this region
});

test('a pinned unit does not change the ids of its namesakes', () => {
  assert.deepEqual(ids([unit('L1', 'Raven'), unit('L2', 'Raven')], { L1: 'raven' }), ['raven', 'raven-l2']);
});

test('pinsFor finds the GEM unit of each curated field by its wiki page', () => {
  const records = [{ id: 'asia-field-daqing', npdid: 'daqing', url: 'https://w/Daqing' }, { id: 'asia-field-other', npdid: 'other', url: 'https://w/Other' }];
  const units = [{ ProjectID: 'L1', Wiki: 'https://w/Daqing' }, { ProjectID: 'L2', Wiki: 'https://w/Other' }];
  assert.deepEqual(pinsFor(new Set(['asia-field-daqing', 'asia-field-gone']), records, units), { pins: { L1: 'daqing' }, missing: ['asia-field-gone'] });
});

test('every curated field from GEM is pinned to its GEM unit', () => {
  const pinned = new Set(Object.values(gemPins()));
  const baseline = JSON.parse(readFileSync(new URL('./data-check-baseline.json', import.meta.url), 'utf8'));
  const loose = [...curatedIds(baseline)].filter((id) => GEM_REGIONS[id.split('-field-')[0]] && !pinned.has(withoutRegion(id)));
  assert.deepEqual(loose, [], 'run node scripts/gemIds.mjs (see the file) after changing scripts/overlaps.mjs, scripts/gemPlaces.mjs or the baseline');
});
