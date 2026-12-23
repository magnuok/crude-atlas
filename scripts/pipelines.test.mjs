// node --test scripts/pipelines.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pipelineOwner } from './gemInfrastructure.mjs';

const pipe = (StartCountryOrArea, CountriesOrAreas, EndCountryOrArea) => ({ StartCountryOrArea, CountriesOrAreas, EndCountryOrArea });

test('pipelineOwner: a cross-border pipeline belongs to the region of its start country only', () => {
  assert.equal(pipelineOwner(pipe('Canada', 'Canada; United States', 'United States')), 'ca');
  assert.equal(pipelineOwner(pipe('Turkmenistan', 'Turkmenistan; Uzbekistan; Kazakhstan; China', 'China')), 'cis');
  assert.equal(pipelineOwner(pipe('Algeria', 'Algeria; Morocco; Spain', 'Spain')), 'af');
});

test('pipelineOwner: without a known start country, the first listed country with a region', () => {
  assert.equal(pipelineOwner(pipe('', 'Nowhere Land; Mexico; United States', '')), 'mx');
  assert.equal(pipelineOwner(pipe(null, 'Iran; Pakistan', null)), 'me');
});

test('pipelineOwner: pipelines touching a country with a national source are left to that source', () => {
  assert.equal(pipelineOwner(pipe('Bolivia', 'Bolivia; Brazil', 'Brazil')), null);
  assert.equal(pipelineOwner(pipe('Russia', 'Russia; Finland; Sweden; Denmark; Germany', 'Germany')), null);
});
