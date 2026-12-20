import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareParams, shareUrl, shareTitle } from '../src/lib/shareCore.mjs';
import { stateFromParams } from '../src/lib/navCore.mjs';

const base = 'https://crudeatlas.app/';
const fallback = { tab: 'explore', lens: 'oilgas', where: 'world', browse: null, id: null, company: null, about: false, focus: null, country: null, year: null };
const open = (url) => stateFromParams(new URL(url).searchParams, fallback);

test('a feature link opens that feature', () => {
  const url = shareUrl(base, { id: 'no-field-43506' });
  assert.equal(url, 'https://crudeatlas.app/?id=no-field-43506');
  assert.equal(open(url).id, 'no-field-43506');
  assert.equal(open(url).tab, 'explore');
});

test('a tanker link carries its ais- id', () => {
  assert.equal(open(shareUrl(base, { id: 'ais-257123000' })).id, 'ais-257123000');
});

test('a company link opens its profile', () => {
  const s = open(shareUrl(base, { company: 'equinor' }));
  assert.equal(s.company, 'equinor');
  assert.equal(s.tab, 'companies');
});

test('country and basin links', () => {
  assert.equal(shareUrl(base, { where: 'c:NO' }), 'https://crudeatlas.app/?where=c:NO');
  assert.equal(open(shareUrl(base, { where: 'c:NO' })).where, 'c:NO');
  assert.equal(open(shareUrl(base, { report: 'NO' })).report, 'NO');
  const basin = shareUrl(base, { report: 'b:permian' });
  assert.equal(basin, 'https://crudeatlas.app/?report=b:permian');
  assert.equal(open(basin).report, 'b:permian');
});

test('odd characters in ids are escaped', () => {
  const url = shareUrl(base, { company: 'Aker BP & Co' });
  assert.equal(open(url).company, 'Aker BP & Co');
});

test('nothing to share is the app itself', () => {
  assert.deepEqual(shareParams({}), {});
  assert.equal(shareUrl(base, {}), base);
});

test('shareTitle', () => {
  assert.equal(shareTitle('Johan Sverdrup', 'Field · NO'), 'Johan Sverdrup – Field · NO · Crude Atlas');
  assert.equal(shareTitle('Equinor'), 'Equinor · Crude Atlas');
});
