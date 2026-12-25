import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farFromNamesakes } from './fieldPositions.mjs';

const at = (lon, lat) => [lon, lat, lon, lat];
const field = (name, box, more) => ({ id: `x-field-${name.toLowerCase()}`, name, country: 'EG', box, ...more });
const site = (name, box, country = 'EG') => ({ name, country, box });

test('a field far from the one flare or platform with its name is found', () => {
  const found = farFromNamesakes({ fields: [field('Barq', at(28.41, 29.3))], sites: [site('Flaring – Al Barq', at(28.0, 29.76))] });
  assert.equal(found.length, 1);
  assert.equal(found[0].id, 'x-field-barq');
  assert.equal(found[0].site, 'Flaring – Al Barq');
  assert.equal(found[0].km, 65);
});

test('a field near a site with its name is left alone, whatever other sites there are', () => {
  const sites = [site('Flaring – Barq', at(28.5, 29.4)), site('Barq Terminal', at(33, 27))];
  assert.deepEqual(farFromNamesakes({ fields: [field('Barq', at(28.41, 29.3))], sites }), []);
});

test('only the whole name counts, in the same country, and sites that lie together', () => {
  const fields = [field('Barq', at(28.41, 29.3))];
  assert.deepEqual(farFromNamesakes({ fields, sites: [site('Barq South', at(33, 27))] }), []);
  assert.deepEqual(farFromNamesakes({ fields, sites: [site('Barq', at(33, 27), 'LY')] }), []);
  assert.deepEqual(farFromNamesakes({ fields, sites: [site('Barq', at(33, 27)), site('Barq', at(30, 31))] }), []);
});

test('fields with an outline and reviewed fields are left out', () => {
  const sites = [site('Barq', at(33, 27))];
  assert.deepEqual(farFromNamesakes({ fields: [field('Barq', [28, 29, 28.4, 29.3])], sites }), []);
  assert.deepEqual(farFromNamesakes({ fields: [field('Barq', at(28.41, 29.3))], sites, reviewed: { 'x-field-barq': 'why' } }), []);
});

test('countries where one name stands for many places are left out', () => {
  const sites = [site('Horse Creek', at(-81.9, 38.2), 'US')];
  const fields = [{ ...field('Horse Creek', at(-103, 47)), country: 'US' }];
  assert.equal(farFromNamesakes({ fields, sites }).length, 1);
  assert.deepEqual(farFromNamesakes({ fields, sites }, { skip: ['US'] }), []);
});
