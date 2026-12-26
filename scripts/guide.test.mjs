import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_STEPS, opensByItself } from '../src/lib/guideCore.ts';
import { paramsFromState } from '../src/lib/navCore.ts';
import { LENS_CHIPS } from '../shared/lensCore.ts';

const first = { search: '', hash: '', usedBefore: false };

test('the guide opens by itself on a first visit to the front page', () => {
  assert.equal(opensByItself(first), true);
});

test('not for someone who has used the app before', () => {
  assert.equal(opensByItself({ ...first, usedBefore: true }), false);
});

test('not when the browser keeps nothing: it would come back every time', () => {
  assert.equal(opensByItself({ ...first, usedBefore: null }), false);
});

test('a link goes straight to what was shared', () => {
  for (const search of ['?id=no-43774', '?company=equinor', '?report=NO', '?report=b:permian', '?where=c:NO', '?country=CHN', '?lens=energy&trade=eu', '?tab=mine', '?tab=settings', '?year=1973', '?tour', '?focus=NO'])
    assert.equal(opensByItself({ ...first, search }), false, search);
  assert.equal(opensByItself({ ...first, hash: '#map=9/59.6/5.5' }), false);
});

test('every address the app writes itself counts as a link', () => {
  const base = { tab: 'explore', lens: 'oilgas', where: 'world', browse: null, id: null, company: null, about: false, focus: null, country: null, trade: null, year: null, stats: null, report: null, full: false };
  const states = [
    { id: 'x' }, { company: 'x' }, { focus: 'NO' }, { lens: 'energy', country: 'CHN' }, { lens: 'energy', trade: 'eu' }, { lens: 'energy', prices: true }, { lens: 'history', year: 1973 }, { lens: 'emissions' },
    { browse: { what: 'fields', where: 'world', sort: 'oe12' } }, { where: 'c:NO' }, { stats: 'no' }, { report: 'NO' }, { full: true }, { about: true }, { tab: 'companies' },
  ];
  for (const s of states) {
    const params = paramsFromState({ ...base, ...s });
    assert.ok(Object.keys(params).length > 0, JSON.stringify(s));
    assert.equal(opensByItself({ ...first, search: `?${new URLSearchParams(params)}` }), false, JSON.stringify(params));
  }
});

test('a tracking parameter leaves it the front page', () => {
  assert.equal(opensByItself({ ...first, search: '?utm_source=linkedin&fbclid=abc' }), true);
});

test('four short steps, in the words of the interface', () => {
  assert.deepEqual(GUIDE_STEPS.map((s) => s.id), ['map', 'search', 'views', 'panels']);
  for (const s of GUIDE_STEPS) {
    for (const text of [s.text, s.touch]) {
      assert.ok(text.length <= 190, `${s.id}: ${text.length} characters`);
      assert.doesNotMatch(text, /\blens|∝|\bMine\b/, s.id);
    }
    assert.doesNotMatch(s.touch, /click/i, s.id);
  }
});

test('the steps name the buttons as they are labelled', () => {
  const text = (id) => GUIDE_STEPS.find((s) => s.id === id);
  for (const chip of LENS_CHIPS) for (const k of ['text', 'touch']) assert.ok(text('views')[k].includes(chip.label), chip.label);
  for (const tab of ['Explore', 'Companies', 'Saved']) for (const k of ['text', 'touch']) assert.ok(text('panels')[k].includes(tab), tab);
});
