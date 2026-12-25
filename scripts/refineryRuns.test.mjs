import test from 'node:test';
import assert from 'node:assert/strict';
import { capacityOf, isRefinery, matchRefineries, runsOf } from './refineryRuns.mjs';

const est = (id, name, lon, lat, cap) => ({ id, name, lon, lat, cap });
const ref = (id, name, lon, lat, capacity, operator) => ({ id, name, lon, lat, capacity, operator });

test('a refinery gets the estimate at the same place, when the names share a word', () => {
  const m = matchRefineries([ref('a', 'Pernis', 4.37, 51.884, '404 000 bbl/d', 'Shell')], [est('p', 'Shell Pernis Refinery', 4.3681, 51.8836, 447), est('b', 'ExxonMobil Botlek Refinery', 4.33, 51.88, 195)]);
  assert.deepEqual([...m], [['a', 'p']]);
});

test('neighbours are not mixed up: Lytton and Bulwer Island lie 2 km apart', () => {
  const m = matchRefineries([ref('b', 'Bulwer Island', 153.13, -27.42), ref('l', 'Lytton', 153.15, -27.42)], [est('L', 'Ampol Lytton Refinery', 153.149, -27.42, 109), est('B', 'BP Bulwer Island Refinery', 153.131, -27.42, 102)]);
  assert.deepEqual(new Map([...m].sort()), new Map([['b', 'B'], ['l', 'L']]));
});

test('without a shared word: only the one estimate near the one refinery, of a like size', () => {
  const nayara = est('n', 'Nayara Vadinar Oil Refinery', 69.7, 22.3, 400);
  assert.equal(matchRefineries([ref('e', 'Essar', 69.701, 22.301, '405 000 bbl/d')], [nayara]).get('e'), 'n');
  assert.equal(matchRefineries([ref('e', 'Essar', 69.701, 22.301, '90 000 bbl/d')], [nayara]).size, 0, 'a fourth of the size');
  assert.equal(matchRefineries([ref('e', 'Essar', 69.701, 22.301)], [nayara]).size, 0, 'size not known');
  assert.equal(matchRefineries([ref('e', 'Essar', 69.701, 22.301, '405 000 bbl/d'), ref('f', 'Other', 69.705, 22.301, '400 000 bbl/d')], [nayara]).size, 0, 'two refineries');
});

test('further away: the place name and a like size are needed, a company name is not enough', () => {
  const many = [1, 2, 3, 4].map((i) => est(`s${i}`, `Sinopec Place${i} Refinery`, 100 + i, 30, 100));
  assert.equal(matchRefineries([ref('t', 'Tianjin', 117.4, 38.8, '100 000 bbl/d')], [est('d', 'PetroChina Tianjin Dagang Refinery', 117.44, 38.79, 100), ...many]).get('t'), 'd');
  assert.equal(matchRefineries([ref('q', 'Quanzhou Sinopec', 101.1, 30, '100 000 bbl/d')], many).size, 0);
});

test('runs: thousand barrels a day per year, with leap years, and none for a year without a figure', () => {
  assert.deepEqual(runsOf(new Map([[2023, 127846588], [2024, 124805837], [2025, 103766928]]), [2022, 2023, 2024, 2025]), [null, 350, 341, 284]);
  assert.equal(runsOf(new Map([[2023, 0]]), [2022, 2023]), null, 'nothing known');
});

test('a town with several refineries, or a company name, needs a like size too', () => {
  const ploiesti = [est('p', 'Petrotel Lukoil Ploiesti Refinery', 26, 45, 54), est('v', 'Rompetrol Vega Ploiesti Refinery', 26.03, 45, 8)];
  assert.equal(matchRefineries([ref('a', 'Ploiesti', 26.005, 45, '20 000 bbl/d', 'Astra SA')], ploiesti).size, 0);
  assert.equal(matchRefineries([ref('i', 'Inchon', 126.4, 37, '340 000 bbl/d', 'Hyundai Oil Refinery Co.')], [est('d', 'Hyundai Lotte Daesan Condensate Splitter', 126.41, 37, 158)]).size, 0);
});

test('pairs kept by hand come first, wherever the two lists put them', () => {
  const m = matchRefineries([ref('ogim-260', 'Essar', 69.7, 22.3)], [est('3143915', 'Nayara Vadinar Oil Refinery', 69.71, 22.31, 401)]);
  assert.equal(m.get('ogim-260'), '3143915');
});

test('further away, a town with two refineries is not enough; some look-alikes are never paired', () => {
  const alex = [est('m', 'MIDOR Alexandria Refinery', 29.9, 31, 100), est('x', 'AMOC Alexandria Refinery', 29.95, 31, 100)];
  assert.equal(matchRefineries([ref('e', 'Alexandria', 29.82, 31, '100 000 bbl/d')], alex).size, 0);
  assert.equal(matchRefineries([ref('ogim-175', 'Gothenburg', 11.9, 57.7, '13 000 bbl/d', 'Ab Nynas Petroleum')], [est('p', 'Preemraff Gothenburg Refinery', 11.91, 57.7, 132)]).size, 0, 'the bitumen plant beside it');
});

test('settled by hand: the two at Yanbu, and Mongstad, which Norway lists as a plant on land', () => {
  const m = matchRefineries(
    [ref('ogim-340', 'Yanbu', 38.24, 23.977, '225 000 bbl/d', 'Saudi Arabian Oil Co.'), ref('ogim-341', 'Yanbu', 38.315, 23.944, '400 000 bbl/d', 'Saudi Aramco-Mobil')],
    [est('1753769', 'SAMREF Yanbu Refinery', 38.233, 23.981, 400), est('1753774', 'YASREF Yanbu Refinery', 38.283, 23.96, 400), est('40040650', 'Saudi Aramco Yanbu Refinery', 38.292, 23.956, 230)],
  );
  assert.deepEqual([m.get('ogim-340'), m.get('ogim-341')], ['40040650', '1753769']);
  assert.ok(isRefinery({ id: 'no-facility-286701', category: 'onshore' }));
  assert.ok(isRefinery({ id: 'x', category: 'refinery' }));
  assert.ok(!isRefinery({ id: 'no-facility-286729', category: 'onshore' }));
});

test('a capacity well below what the refinery runs now is not shown', () => {
  assert.equal(capacityOf(15, [31, 33]), null);
  assert.equal(capacityOf(301, [300, 340]), 301, 'a little above its nameplate is common');
  assert.equal(capacityOf(205, [349, 200]), 205, 'cut since then');
  assert.equal(capacityOf(null, [5]), null);
});
