import test from 'node:test';
import assert from 'node:assert/strict';
import { countryInsights, insightCountries, timesText, worldInsights } from '../src/lib/insightsCore.ts';
import { HISTORY_EVENTS } from '../src/config/historyEvents.ts';

const NONE = { history: null, trade: null, live: null, countries: null, emissions: null, companies: null };
const by = (list, id) => list.find((i) => i.id === id);
const world = (d, events = []) => worldInsights({ ...NONE, ...d }, events);
const country = (d, code, events = []) => countryInsights({ ...NONE, ...d }, code, events);

/** 2014–2024, straight from the first value to the last; null stays null */
const run = (a, b) => Array.from({ length: 11 }, (_, i) => (a == null && i < 10 ? null : (a ?? b) + ((b - (a ?? b)) * i) / 10));
const maker = (code, name, oil, gas = [0, 0]) => ({ code, name, lon: 0, lat: 0, from: 2014, oil: run(...oil), gas: run(...gas) });
const history = (countries) => ({
  from: 2014, to: 2024, countries,
  world: { oil: run(0, 0).map((_, i) => countries.reduce((s, c) => s + (c.oil[i] ?? 0), 0)), gas: run(0, 0).map((_, i) => countries.reduce((s, c) => s + (c.gas[i] ?? 0), 0)) },
});
const three = history([maker('USA', 'United States', [12, 17]), maker('SAU', 'Saudi Arabia', [40, 43]), maker('NOR', 'Norway', [48, 40])]);
const energy = (code, name, more = {}) => ({ code, name, ...more });
const file = (countries, w = null) => ({ countries, world: w });

test('the world’s production: who gained most, how much three countries make', () => {
  const list = world({ history: three });
  const share = by(list, 'world-share-oil');
  assert.equal(share.title, 'Norway’s share of world oil production fell from 48 % to 40 %');
  assert.equal(share.period, '2014–2024');
  assert.deepEqual(share.see, { to: 'history', year: 2024, fuel: 'oil' });
  assert.equal(by(list, 'world-top-oil').title, 'Three countries produced 100 % of the world’s oil: Saudi Arabia, Norway and the United States');
  assert.equal(share.chart.unit, '%');
  assert.ok(Math.abs(share.chart.rows[0].v - 48) < 1e-9);
  // 100 in 2014 and in 2024, no gas: the newest year is not below any other
  assert.equal(by(list, 'world-record')?.period, '2024');
  assert.equal(by(list, 'world-top-gas'), undefined);
});

test('no record when the newest year is not the highest', () => {
  assert.equal(by(world({ history: history([maker('NOR', 'Norway', [50, 40], [9, 8])]) }), 'world-record'), undefined);
});

test('a share that hardly moved makes no sentence', () => {
  const still = history([maker('USA', 'United States', [50, 50.5]), maker('NOR', 'Norway', [50, 49.5])]);
  assert.equal(by(world({ history: still }), 'world-share-oil'), undefined);
});

test('a figure missing ten years ago is unknown, not zero', () => {
  const h = history([maker('GUY', 'Guyana', [null, 60]), maker('NOR', 'Norway', [50, 50])]);
  assert.match(by(world({ history: h }), 'world-share-oil').title, /^Norway/);
  assert.equal(by(country({ history: h, countries: file([energy('GUY', 'Guyana')]) }, 'GUY'), 'GUY-change-oil'), undefined);
});

test('a country: its place in the world, its change, its peak', () => {
  const list = country({ history: three, countries: file([energy('USA', 'United States')]) }, 'USA');
  assert.equal(by(list, 'USA-rank').title, 'The United States was the world’s 3rd largest producer of oil, with 17 %');
  assert.equal(by(list, 'USA-change-oil').title, 'The United States’ oil production rose by 42 %, to its highest ever');
  const past = history([maker('GBR', 'United Kingdom', [100, 20]), maker('NOR', 'Norway', [50, 50])]);
  const peak = by(country({ history: past, countries: file([energy('GBR', 'United Kingdom')]) }, 'GBR'), 'GBR-peak-oil');
  assert.equal(peak.title, 'The United Kingdom’s oil production was 20 % of its 2014 peak');
  assert.equal(peak.period, '2014 and 2024');
  assert.equal(by(country({ history: past, countries: file([energy('GBR', 'United Kingdom')]) }, 'GBR'), 'GBR-change-oil'), undefined);
});

test('the newest twelve months against the last full year', () => {
  const w = { code: 'WORL', name: 'World', liquidsKbd: 1000, liquidsYear: 2025, liquids12Kbd: 970, liquids12To: '2026-08' };
  const i = by(world({ countries: file([], w) }), 'world-latest');
  assert.equal(i.title, 'World oil production was 3 % lower than in 2025');
  assert.equal(i.period, '12 months to Aug 2026');
  assert.equal(by(world({ countries: file([], { ...w, liquids12Kbd: 995 }) }), 'world-latest'), undefined);
  // twelve months that end in the same year are that year
  assert.equal(by(world({ countries: file([], { ...w, liquids12To: '2025-12' }) }), 'world-latest'), undefined);
});

const node = (id, name, code) => ({ id, name, lon: 0, lat: 0, ...(code ? { code } : {}) });
const flow = (from, to, fuel, value) => ({ from, to, fuel, value, year: 2024, unit: fuel === 'lng' ? 'bcm' : 'Mt', mtoe: value });
const trade = {
  years: { oil: 2024, gas: 2025 },
  nodes: [node('SAU', 'Saudi Arabia', 'SAU'), node('CHN', 'China', 'CHN'), node('NOR', 'Norway', 'NOR'), node('USA', 'United States', 'USA'), node('eu', 'Europe'), node('QAT', 'Qatar', 'QAT')],
  flows: [flow('SAU', 'CHN', 'crude', 60), flow('NOR', 'USA', 'crude', 10), flow('USA', 'eu', 'lng', 20), flow('QAT', 'CHN', 'lng', 10)],
};

test('trade is told with the years of its figures, in the past tense', () => {
  const list = world({ trade });
  const pair = by(list, 'world-pair');
  assert.equal(pair.title, '70 % of the oil and gas traded between regions went from the Middle East to Asia Pacific');
  assert.equal(pair.period, 'Oil 2024, gas 2025');
  assert.equal(by(list, 'world-lng').title, 'The United States sold the most LNG, 67 % of the world’s');
  assert.equal(by(list, 'world-lng').period, '2025');
  const china = by(country({ trade, countries: file([energy('CHN', 'China')]) }, 'CHN'), 'CHN-partner');
  assert.equal(china.title, 'China got all of its oil imports from Saudi Arabia and all of its LNG imports from Qatar');
  assert.deepEqual(china.see, { to: 'trade', fuel: 'total', country: 'CHN' });
});

const EVENTS = [
  { id: 'shale', year: 2008, title: 'Shale', explains: { what: ['NOR:oil:down'], until: 2024 } },
  { id: 'strait', year: 2026, title: 'Strait', shifts: { production: ['me'], trade: ['me', 'ap'] } },
];

test('a later event that changed the picture is named, until the figures cover its year', () => {
  assert.equal(by(world({ trade }, EVENTS), 'world-pair').since.id, 'strait');
  assert.equal(by(world({ trade: { ...trade, years: { oil: 2026, gas: 2026 } } }, EVENTS), 'world-pair').since, undefined);
  // only where it matters: Norway sells to the United States
  const of = (code, name) => by(country({ trade, countries: file([energy(code, name)]) }, code, EVENTS), `${code}-partner`).since?.id;
  assert.equal(of('CHN', 'China'), 'strait');
  assert.equal(of('NOR', 'Norway'), undefined);
});

test('an event is the background as long as it explains the figures', () => {
  assert.equal(by(world({ history: three }, EVENTS), 'world-share-oil').background.id, 'shale');
  const later = [{ ...EVENTS[0], explains: { ...EVENTS[0].explains, until: 2023 } }];
  assert.equal(by(world({ history: three }, later), 'world-share-oil').background, undefined);
});

test('the events of History name what an insight can say', () => {
  for (const e of HISTORY_EVENTS) {
    for (const w of e.explains?.what ?? []) assert.match(w, /^(brent:(up|down)|(world|[A-Z]{3}):(oil|gas):(up|down|peak|drop|gain))$/, e.id);
    if (e.explains) assert.ok(e.explains.until >= e.year, e.id);
  }
});

const live = (over = {}) => ({
  daily: { brent: [['2025-12-22', 62], ['2026-12-22', 93]], wti: [], us: [] },
  monthly: { us: [['2026-10', 3], ['2026-11', 3]], europe: [['2026-10', 12], ['2026-11', 28.4]], japan: [] }, ...over,
});

test('prices: a year apart, and two markets in the same month', () => {
  const list = world({ live: live() });
  assert.equal(by(list, 'brent').title, 'Brent oil cost 50 % more than a year before');
  assert.equal(by(list, 'brent').period, '22 Dec 2026');
  assert.equal(by(list, 'gas-gap').title, 'Gas in Europe cost more than 9 times as much as in the United States');
  assert.equal(by(list, 'gas-gap').period, 'Nov 2026');
  // Europe is a month behind: October against October
  const behind = live({ monthly: { us: [['2026-10', 3], ['2026-11', 1]], europe: [['2026-10', 12]], japan: [] } });
  assert.equal(by(world({ live: behind }), 'gas-gap').title, 'Gas in Europe cost 4 times as much as in the United States');
  assert.equal(by(world({ live: behind }), 'gas-gap').period, 'Oct 2026');
  const calm = live({ daily: { brent: [['2025-12-22', 62], ['2026-12-22', 63]], wti: [], us: [] }, monthly: { us: [['2026-11', 3]], europe: [['2026-11', 3.5]], japan: [] } });
  assert.deepEqual(world({ live: calm }), []);
});

test('how many times as much', () => {
  assert.deepEqual([3, 9.65, 2.3, 13.18].map(timesText), ['3 times', 'almost 10 times', 'more than 2 times', 'more than 13 times']);
});

test('companies: what three hold, not where there are only a few', () => {
  const companies = [40, 25, 10, 10, 8, 7].map((equity, i) => ({ name: 'ABCDEF'[i], equity }));
  assert.equal(by(world({ companies }), 'world-companies').title, 'Three companies held 75 % of the production in the data: A, B and C');
  assert.equal(by(country({ companies, countries: file([energy('NOR', 'Norway')]) }, 'NOR'), 'NOR-companies').title, 'Three companies held 75 % of Norway’s production in the data: A, B and C');
  assert.deepEqual(world({ companies: companies.slice(0, 4) }), []);
});

const co2 = (code, name, a, b) => ({ code, name, from: 2015, oil: run(a, b), gas: run(0, 0), flaring: run(0, 0) });
test('emissions: who releases most, and where they rose most', () => {
  const emissions = { world: co2('', '', 100, 200), countries: [co2('USA', 'USA', 60, 58), co2('CHN', 'China', 20, 50), co2('NOR', 'Norway', 1, 0.7)] };
  const countries = file([energy('USA', 'United States'), energy('CHN', 'China'), energy('NOR', 'Norway')]);
  const list = world({ emissions, countries });
  assert.equal(by(list, 'world-emitter').title, 'The United States released 29 % of the world’s CO₂ from oil and gas, the most of any country');
  assert.equal(by(list, 'world-emissions-growth').title, 'CO₂ from oil and gas rose the most in China: from 20.0 to 50.0 Mt a year'.replaceAll('.0', ''));
  assert.equal(by(country({ emissions, countries }, 'CHN'), 'CHN-emissions').title, 'China’s CO₂ from oil and gas rose by 150 %, to 25 % of the world’s');
  assert.equal(by(country({ emissions, countries }, 'USA'), 'USA-emissions').title, 'The United States released 29 % of the world’s CO₂ from oil and gas');
  assert.equal(by(country({ emissions, countries }, 'NOR'), 'NOR-emissions').title, 'Norway’s CO₂ from oil and gas fell by 30 %');
});

test('what a country makes against what it uses, only in the same year and when the source agrees with itself', () => {
  const c = (o, more = {}) => energy('NOR', 'Norway', { oilProductionTwh: o, gasProductionTwh: 0, oilConsumptionTwh: 100, gasConsumptionTwh: 0, oilProductionYear: 2024, gasProductionYear: 2024, oilConsumptionYear: 2024, gasConsumptionYear: 2024, ...more });
  const title = (x) => by(country({ countries: file([x]) }, 'NOR'), 'NOR-balance')?.title;
  assert.equal(title(c(400)), 'Norway produced 4 times as much oil and gas as it used');
  assert.equal(title(c(160)), 'Norway produced 60 % more oil and gas than it used');
  assert.equal(title(c(38)), 'Norway produced 38 % of the oil and gas it used');
  assert.equal(title(c(0)), 'Norway produced none of the oil and gas it used');
  assert.equal(title(c(100)), undefined);
  assert.equal(title(c(38, { gasConsumptionYear: 2011 })), undefined);
  // 0 in one series, 750,000 barrels a day in another
  assert.equal(title(c(0, { crudeKbd: 750 })), undefined);
});

test('nothing loaded, or a country nobody knows: nothing said, nothing broken', () => {
  assert.deepEqual(world({}), []);
  assert.deepEqual(country({}, 'NOR'), []);
  assert.deepEqual(country({ history: three, trade, countries: file([energy('NOR', 'Norway')]) }, 'XXX'), []);
  assert.deepEqual(insightCountries(null), []);
  assert.deepEqual(insightCountries(file([energy('NOR', 'Norway', { oilProductionTwh: 1 }), energy('ATA', 'Antarctica'), energy('DZA', 'Algeria', { gasProductionTwh: 1 })])).map((c) => c.name), ['Algeria', 'Norway']);
});
