import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTER_CREDIT, register } from './storageRegister.mjs';
import { LEFT_OUT, PROJECTS } from './storageProjects.mjs';
import { combine } from './storageCore.mjs';

const url = 'https://zenodo.org/records/1';
const today = '2026-12-24';
const EOR = 'Geological Storage with Oil Recovery';
const year = (y, mt, basis = null, method = 'annual') => ({ year: y, mt, method, basis });
const row = (id, years, more = {}) => ({ id, name: id, country: 'USA', type: 'Geological Storage', years, ...more });
/** Every project of the list with a figure, except those given */
const others = (...ids) => Object.keys(PROJECTS).filter((id) => !ids.includes(id)).map((id) => row(id, [year(2025, 1)]));
const read = (...rows) => {
  const r = register([...rows, ...others(...rows.map((x) => x.id))], { url, today });
  return { ...r, one: r.features.find((f) => f.properties.id === PROJECTS[rows[0].id]?.id)?.properties };
};

test('the hand-kept list: 42 projects in 11 countries, each with a position and where it is from', () => {
  const list = Object.values(PROJECTS);
  assert.equal(list.length, 42);
  assert.equal(new Set(list.map((p) => p.country)).size, 11);
  assert.equal(new Set(list.map((p) => p.id)).size, 42, 'an id each');
  for (const p of list) {
    assert.match(p.id, /^(us|ca|br|eu|asia|me|au)-storage-[a-z0-9-]+$/);
    assert.ok(p.name && p.operator && p.place && p.from, p.id);
    assert.ok(Math.abs(p.at[0]) <= 180 && Math.abs(p.at[1]) <= 90, p.id);
    assert.ok(!/^CO₂ from/.test(p.from), `${p.id}: the label says "CO₂ from" already`);
  }
});

test('no project is both shown and left out, and each one left out has its reason', () => {
  for (const [id, { why }] of Object.entries(LEFT_OUT)) {
    assert.ok(!PROJECTS[id], id);
    assert.ok(why, id);
  }
});

test('a project of the register: its latest figure with the year, the total, and every year', () => {
  const { one, problems } = read(row('PRJ-USA-denver', [year(2020, 2, 'program_net'), year(2021, 3.5, 'program_net'), year(2023, 6.76614, 'program_net')], { type: EOR }));
  assert.deepEqual(problems, []);
  assert.equal(one.stage, 'Oil recovery');
  assert.deepEqual([one.latest, one.year, one.since, one.total], [6.76614, 2023, '2020', 12.26614]);
  assert.deepEqual(one.years, { from: 2020, mt: [2, 3.5, null, 6.76614] }, 'a year without a figure is a gap, not 0');
  assert.deepEqual([one.name, one.country, one.field.id], ['Denver Unit', 'US', 'us-field-wasson-occidental-permian-oil-and-gas-asset']);
  assert.deepEqual([one.credit, one.url, one.kind], [REGISTER_CREDIT, url, 'storage']);
  assert.equal(one.place, undefined, 'where the position is from is for us, not for the reader');
});

test('pure storage is Storing; a type the atlas does not know is reported', () => {
  assert.equal(read(row('PRJ-AUS-gorgon', [year(2024, 1.3)])).one.stage, 'Storing');
  const odd = read(row('PRJ-AUS-gorgon', [year(2024, 1.3)], { type: 'Mineralisation' }));
  assert.equal(odd.one, undefined);
  assert.match(odd.problems[0], /PRJ-AUS-gorgon.*Mineralisation/);
});

test('it stores since the first year with CO₂, not the first year of the table', () => {
  assert.equal(read(row('PRJ-USA-petranova', [year(2021, 0, 'net_stored'), year(2022, 0, 'net_stored'), year(2023, 0.4, 'program_net')], { type: EOR })).one.since, '2023');
});

test('years spread evenly from a published total are named', () => {
  const { one } = read(row('PRJ-CHN-jilin', [year(2022, 0.2, 'net_stored', 'cumulative_distributed'), year(2023, 0.2, 'net_stored', 'cumulative_distributed'), year(2024, 0.4, 'net_stored')], { type: EOR }));
  assert.deepEqual(one.spread, [2022, 2023]);
  assert.equal(read(row('PRJ-CHN-jilin', [year(2024, 0.4)], { type: EOR })).one.spread, undefined);
});

test('what a figure measures: stayed underground, pumped down, or not said', () => {
  const measure = (basis) => read(row('PRJ-CHN-jilin', [year(2024, 0.4, basis)], { type: EOR })).one.measure;
  assert.deepEqual(['net_stored', 'program_net', 'gross_injected', 'co2_received', 'not_stated'].map(measure), ['net', 'net', 'gross', 'gross', 'unknown']);
  assert.equal(measure(null), 'unknown', 'empty says nothing about oil recovery');
  assert.equal(read(row('PRJ-AUS-gorgon', [year(2024, 1.3)])).one.measure, 'net', 'the register leaves it empty for pure storage');
  assert.equal(measure('something new'), 'unknown');
});

test('the latest year decides what the figure measures; earlier years that measure something else are said', () => {
  const { one } = read(row('PRJ-USA-farnworth', [year(2018, 0.1, 'gross_injected'), year(2024, 0.1, 'program_net')], { type: EOR }));
  assert.deepEqual([one.measure, one.mixed], ['net', true]);
  assert.equal(read(row('PRJ-USA-nbu', [year(2019, 1, 'net_stored'), year(2024, 1, 'program_net')], { type: EOR })).one.mixed, undefined, 'both are what stayed underground');
});

test('Norway keeps its regulator’s data; what is left out by the rule is silent', () => {
  const [leftOut] = Object.keys(LEFT_OUT);
  const { features, problems } = read(row('PRJ-NOR-sleipner', [year(2025, 1)], { country: 'Norway' }), row(leftOut, [year(2025, 1)]));
  assert.equal(features.length, 42);
  assert.deepEqual(problems.filter((p) => !p.includes(leftOut)), []);
});

test('a project on neither list is not shown, and reported', () => {
  const { features, problems } = read(row('PRJ-USA-new', [year(2025, 3)], { name: 'New Hub' }));
  assert.equal(features.length, 42);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /New Hub \(PRJ-USA-new, USA\).*scripts\/storageProjects\.mjs/);
});

test('a listed project the register no longer has, or has no figure for, is reported', () => {
  const gone = register(others('PRJ-CAN-quest'), { url, today });
  assert.equal(gone.features.length, 41);
  assert.match(gone.problems[0], /Quest \(PRJ-CAN-quest\) is no longer in the register/);
  const empty = read(row('PRJ-CAN-quest', []));
  assert.equal(empty.one, undefined);
  assert.match(empty.problems[0], /Quest.*no figure/);
});

test('a latest figure more than four years old is reported, until someone has looked at it', () => {
  const old = read(row('PRJ-CAN-quest', [year(2021, 1)]));
  assert.equal(old.one.year, 2021, 'still shown');
  assert.match(old.problems[0], /Quest.*2021/);
  assert.deepEqual(read(row('PRJ-CAN-quest', [year(2022, 1)])).problems, []);
  // Weyburn's figures end in 2022; looked at in 2026
  const weyburn = (now) => register([row('PRJ-CAN-weyburn', [year(2022, 1.9)]), ...others('PRJ-CAN-weyburn')], { url, today: now }).problems.filter((p) => p.includes('Weyburn'));
  assert.deepEqual(weyburn('2028-01-03'), []);
  assert.equal(weyburn('2031-01-03').length, 1);
});

test('a project left out because it had ended is reported when it has new figures', () => {
  const [ended] = Object.entries(LEFT_OUT).find(([, v]) => v.ended);
  assert.deepEqual(read(row(ended, [year(2016, 1)])).problems, []);
  assert.match(read(row(ended, [year(2025, 1)])).problems[0], new RegExp(`${ended}.*2025`));
});

test('the register fails: its projects stay as last published, and a regulator in the same region is still updated', () => {
  const published = (id, country, credit) => ({ properties: { id, country, credit } });
  const previous = [published('eu-storage-ravenna', 'IT', REGISTER_CREDIT), published('eu-storage-x', 'NL', 'NLOG'), published('uk-storage-reg', 'UK', REGISTER_CREDIT)];
  const { features, problems } = combine({
    NL: { features: [published('eu-storage-y', 'NL', 'NLOG')], problems: [] },
    UK: { features: [published('uk-storage-z', 'UK', 'NSTA')], problems: [] },
    Register: { error: new Error('HTTP 503') },
  }, previous);
  assert.deepEqual(features.map((f) => f.properties.id), ['eu-storage-y', 'uk-storage-z', 'eu-storage-ravenna', 'uk-storage-reg']);
  assert.match(problems[0], /^Register: HTTP 503 \(keeps its last published areas\)/);
});

test('a figure repeated three years or more is not a measurement of each year', () => {
  const eor = (id, ...years) => read(row(id, years, { type: EOR })).one;
  const plant = eor('PRJ-UAE-adnoc', year(2022, 0.8, 'co2_received'), year(2023, 0.8, 'co2_received'), year(2024, 0.8, 'co2_received'));
  assert.deepEqual([plant.repeated, plant.typical, plant.total], [[2022, 2023, 2024], true, undefined], 'nothing to add up');
  const later = eor('PRJ-CHN-xinjiang', year(2021, 0.03), year(2022, 0.03), year(2023, 0.03), year(2025, 1));
  assert.deepEqual([later.repeated, later.typical, later.total], [[2021, 2022, 2023], undefined, 1.09]);
  assert.equal(eor('PRJ-CHN-xinjiang', year(2022, 0.03), year(2023, 0.03), year(2024, 0.05)).repeated, undefined, 'twice can be chance');
  assert.equal(eor('PRJ-CHN-xinjiang', year(2021, 0.03), year(2022, 0.03), year(2024, 0.03)).repeated, undefined, 'not in a row');
  assert.equal(eor('PRJ-USA-petranova', year(2021, 0), year(2022, 0), year(2023, 0), year(2024, 0.4)).repeated, undefined, 'nothing pumped is a figure');
  const shared = (y) => year(y, 0.4, 'net_stored', 'cumulative_distributed');
  assert.deepEqual([eor('PRJ-CHN-jilin', shared(2022), shared(2023), shared(2024))].map((p) => [p.repeated, p.spread.length, p.total]), [[undefined, 3, 1.2]], 'a total spread evenly is a real total');
});

test('Otsego’s first five years are a total the register spread evenly, by its own note', () => {
  const { one } = read(row('PRJ-USA-otsego', [2013, 2014, 2015, 2016, 2017, 2018].map((y) => year(y, y < 2018 ? 0.3277384 : 0.31, 'gross_injected')), { type: EOR }));
  assert.deepEqual([one.spread, one.repeated], [[2013, 2014, 2015, 2016, 2017], undefined]);
});

test('what the list knows better than the register', () => {
  assert.match(PROJECTS['PRJ-CAN-weyburn'].from, /Great Plains Synfuels/, 'the source since 2000; the register names only the one since 2014');
  assert.match(PROJECTS['PRJ-CRO-croatia'].says, /81 %/);
  assert.match(PROJECTS['PRJ-UAE-adnoc'].says, /can capture/);
});

test('a negative figure, or two for one year, is reported and not added up', () => {
  const twice = read(row('PRJ-CAN-quest', [year(2023, 1), year(2024, 1), year(2024, 1.2)]));
  assert.deepEqual([twice.one.latest, twice.one.total], [1.2, 2.2]);
  assert.match(twice.problems[0], /Quest.*more than one figure for 2024/);
  const below = read(row('PRJ-CAN-quest', [year(2023, 1), year(2024, -0.2)]));
  assert.deepEqual([below.one.year, below.one.total], [2023, 1]);
  assert.match(below.problems[0], /Quest.*negative figure for 2024/);
});

test('Gorgon says that its years are financial years', () => {
  assert.match(PROJECTS['PRJ-AUS-gorgon'].note, /July 2024 to June 2025/);
});
