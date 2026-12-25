import test from 'node:test';
import assert from 'node:assert/strict';
import { FEED_SOURCES, PLANT_FEEDS, plantFields } from './plantFields.mjs';

const field = (id, name, more = {}) => ({ id, name, region: 'au', country: 'AU', operator: 'Chevron', status: 'Producing', oe12: 1, ...more });
const plant = (id, name, more = {}) => ({ id, name, country: 'AU', ...more });
const from = { label: 'Chevron', url: 'https://example.com/gorgon' };
const list = (...rows) => ({ id: 'test', rows: () => rows });

const world = {
  plants: [plant('p1', 'Gorgon LNG Terminal'), plant('p2', 'Other LNG')],
  fields: [field('f1', 'Gorgon', { oe12: 5 }), field('f2', 'Jansz-Io', { oe12: 9 }), field('f3', 'Old', { status: 'Shut down' }), field('q1', 'Argyle', { operator: 'QGC' }), field('q2', 'Cameron', { operator: 'QGC Upstream Holdings' })],
};

test('a source names plant and fields; the fields come largest first, with who says so', () => {
  const { fedBy, problems } = plantFields(world, [list({ plant: 'p1', fields: ['f1', 'f2'], from })]);
  assert.deepEqual(fedBy.get('p1'), { ids: ['f2', 'f1'], from: [from], whole: false, note: null });
  assert.deepEqual(problems, []);
});

test('a source that does not know our ids can use names and the country', () => {
  const { fedBy } = plantFields(world, [list({ plant: { name: 'GORGON LNG TERMINAL', country: 'AU' }, fields: [{ name: 'Jansz Io', country: 'AU' }], from })]);
  assert.deepEqual(fedBy.get('p1').ids, ['f2']);
});

test('all fields of an operator, and one row for several plants', () => {
  const { fedBy } = plantFields(world, [list({ plant: ['p1', 'p2'], fields: [{ operator: /^QGC\b/, region: 'au' }], from })]);
  assert.deepEqual([fedBy.get('p1').ids, fedBy.get('p2').ids], [['q1', 'q2'], ['q1', 'q2']]);
});

test('two sources on one plant add up; the same field is listed once', () => {
  const other = { label: 'Woodside', url: 'https://example.com/w' };
  const { fedBy } = plantFields(world, [list({ plant: 'p1', fields: ['f1'], from }), list({ plant: 'p1', fields: ['f1', 'f2'], from: other })]);
  assert.deepEqual([fedBy.get('p1').ids, fedBy.get('p1').from], [['f2', 'f1'], [from, other]]);
});

test('one row can rest on two pages', () => {
  const other = { label: 'Woodside', url: 'https://example.com/w' };
  assert.deepEqual(plantFields(world, [list({ plant: 'p1', fields: ['f1'], from: [from, other] })]).fedBy.get('p1').from, [from, other]);
});

test('`whole` holds only while the plant has that one field', () => {
  const row = { plant: 'p1', fields: ['f1'], whole: true, from };
  assert.equal(plantFields(world, [list(row)]).fedBy.get('p1').whole, true);
  assert.equal(plantFields(world, [list(row), list({ plant: 'p1', fields: ['f2'], from })]).fedBy.get('p1').whole, false);
});

test('a field that has stopped is left out without a word; what matches nothing, or two things, is reported', () => {
  const twins = { ...world, fields: [...world.fields, field('f1b', 'Gorgon')] };
  const { fedBy, problems } = plantFields(twins, [list(
    { plant: 'p1', fields: ['f1', 'f3', 'gone'], from },
    { plant: 'nowhere', fields: ['f1'], from },
    { plant: 'p2', fields: [{ name: 'Gorgon', country: 'AU' }], from },
  )]);
  assert.deepEqual(fedBy.get('p1').ids, ['f1']);
  assert.equal(fedBy.has('p2'), false);
  assert.equal(problems.length, 4);
  assert.match(problems[0], /p1.*gone/);
  assert.match(problems[1], /nowhere/);
  assert.match(problems[2], /p2.*Gorgon.*2 fields/);
  assert.match(problems[3], /p2.*no producing field/);
});

test('what a region’s own source wrote on the plant is a source like any other (Kårstø, from Sodir)', () => {
  const { fedBy } = plantFields({ ...world, plants: [plant('p1', 'Kårstø', { fedBy: ['f1', 'f2'] })] }, FEED_SOURCES.filter((s) => s.id === 'registers'));
  assert.deepEqual(fedBy.get('p1'), { ids: ['f2', 'f1'], from: [], whole: false, note: null });
});

test('the list by hand: every row says who says so', () => {
  assert.ok(PLANT_FEEDS.length > 25);
  for (const r of PLANT_FEEDS) assert.ok(r.fields.length && [r.from].flat().every((s) => s.label && /^https:\/\//.test(s.url)), JSON.stringify(r));
  const plants = PLANT_FEEDS.flatMap((r) => r.plant);
  assert.equal(new Set(plants).size, plants.length, 'one row per plant');
});

test('Das Island and the first three plants at Bintulu have their fields', () => {
  const fieldsOf = (id) => PLANT_FEEDS.filter((r) => [r.plant].flat().includes(id)).flatMap((r) => r.fields);
  assert.deepEqual(fieldsOf('ogim-123759'), ['me-field-umm-shaif', 'me-field-lower-zakum', 'me-field-abu-al-bukhoosh']);
  const shared = ['asia-field-b-15', 'asia-field-bakong', 'asia-field-gorek', 'asia-field-larak', 'asia-field-pegaga', 'asia-field-kebabangan'];
  for (const id of ['ogim-123497', 'ogim-123493', 'ogim-123500']) for (const f of shared) assert.ok(fieldsOf(id).includes(f), `${id} ${f}`);
  // as the source has it: Marjoram and Rosmari not for Dua, block SK10 for Tiga alone
  const only = (f) => ['ogim-123497', 'ogim-123493', 'ogim-123500'].filter((id) => fieldsOf(id).includes(f));
  assert.deepEqual(only('asia-field-rosmari-marjoram'), ['ogim-123497', 'ogim-123500']);
  assert.deepEqual(only('asia-field-sk10'), ['ogim-123500']);
  assert.deepEqual(only('asia-field-mlng-dua'), ['ogim-123493']);
});
