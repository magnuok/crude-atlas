import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combine, denmark, handSites, injectionByLicence, netherlands, norway, uk } from './storageCore.mjs';
import { HAND_SITES, LICENCES } from './storageSites.mjs';

const TODAY = '2026-12-23';
const box = (x, y, d = 0.2) => ({ type: 'Polygon', coordinates: [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]] });
const byName = (r, name) => r.features.find((f) => f.properties.name === name)?.properties;
const ms = (d) => Date.parse(`${d}T00:00:00Z`);

// ---- Norway --------------------------------------------------------------------------------------
const noLicence = (p) => ({ geometry: box(3.3, 60.4), properties: { baaKind: 'EXPLORATION LICENCE', baaActive: 'Y', baaDateApproved: ms('2022-07-01'), baaDateValidTo: ms('2028-06-10'), cmpLongName: 'Aker BP ASA', baaFactPageUrl: 'https://factpages.sodir.no/x', ...p } });
const EL001 = noLicence({ baaName: 'EL001', baaKind: 'EXPLOITATION LICENCE', baaDateApproved: ms('2019-01-11'), baaDateValidTo: ms('2060-12-31'), cmpLongName: 'Northern Lights JV DA', baaFactPageUrl: 'https://factpages.sodir.no/storage/pageview/licence/all/34751726' });
const TONNES = [7652.72, 0, 432.1, 27829, 3577, 10662, 18051, 0, 7943, 30906, 26707, 19833, 31631, 14109, 29390, 23581];
const rows = (tonnes, skip = -1) => tonnes.map((t, i) => ({ cslLicenceName: 'EL001', wlbWellboreName: '31/5-A-7 AH', csdYear: 2025 + Math.floor((7 + i) / 12), csdMonth: ((7 + i) % 12) + 1, csdVolumeInjectedMonth: t })).filter((_, i) => i !== skip);

test('Norway: injection figures make a licence Storing, with the tonnes of every month', () => {
  // in any order, as the service gives them
  const p = byName(norway([EL001], [...rows(TONNES)].reverse(), TODAY), 'Northern Lights');
  assert.equal(p.id, 'no-storage-el001');
  assert.equal(p.kind, 'storage');
  assert.equal(p.country, 'NO');
  assert.equal(p.stage, 'Storing');
  assert.equal(p.licence, 'EL001');
  assert.equal(p.operator, 'Northern Lights JV DA');
  assert.equal(p.granted, '2019-01-11');
  assert.equal(p.stored, 252304);
  assert.equal(p.since, '2025-08');
  assert.equal(p.well, '31/5-A-7 AH');
  assert.deepEqual(p.pipeline, { id: 'no-pipeline-762593', name: 'Øygarden → 31/5-A7 EOS' });
  assert.equal(p.months.from, '2025-08');
  assert.equal(p.months.t.length, 16);
  assert.equal(p.months.t[0], 7653);
  assert.equal(p.months.t[1], 0, 'a month reported as 0 is 0');
  assert.match(p.url, /34751726/);
  assert.equal(p.credit, 'Norwegian Offshore Directorate');
});

test('Norway: a month without a row is a gap, not 0', () => {
  const p = byName(norway([EL001], rows(TONNES, 3), TODAY), 'Northern Lights');
  assert.equal(p.months.t.length, 16);
  assert.equal(p.months.t[3], null);
  assert.equal(p.stored, 252304 - 27829);
});

test('Norway: two wells in one month are added up, an empty figure is not a 0', () => {
  const two = injectionByLicence([
    { cslLicenceName: 'EL001', wlbWellboreName: 'A', csdYear: 2026, csdMonth: 1, csdVolumeInjectedMonth: 10 },
    { cslLicenceName: 'EL001', wlbWellboreName: 'B', csdYear: 2026, csdMonth: 1, csdVolumeInjectedMonth: 5 },
    { cslLicenceName: 'EL001', wlbWellboreName: 'B', csdYear: 2026, csdMonth: 2, csdVolumeInjectedMonth: null },
  ]).get('EL001');
  assert.deepEqual(two.months, { from: '2026-01', t: [15] });
  assert.deepEqual(two.wells, ['A', 'B']);
});

test('Norway: without a tonne injected an exploitation licence is Permitted, an exploration licence Exploring', () => {
  for (const injection of [[], rows([0, 0])]) {
    const p = byName(norway([EL001], injection, TODAY), 'Northern Lights');
    assert.equal(p.stage, 'Permitted');
    for (const k of ['stored', 'since', 'months']) assert.equal(k in p, false, k);
  }
  const x = byName(norway([noLicence({ baaName: 'EXL005' })], [], TODAY), 'EXL005');
  assert.equal(x.stage, 'Exploring');
  assert.equal(x.licence, 'EXL005');
  assert.deepEqual(x.at, [3.4, 60.5]);
});

test('Norway: surrendered and expired licences are left out', () => {
  const r = norway([noLicence({ baaName: 'EXL003', baaActive: 'N' }), noLicence({ baaName: 'EXL002', baaDateValidTo: ms('2026-06-01') }), { ...noLicence({ baaName: 'EXL009' }), geometry: null }, noLicence({ baaName: 'EXL004' })], [], TODAY);
  assert.deepEqual(r.features.map((f) => f.properties.name), ['EXL004']);
});

// ---- United Kingdom ------------------------------------------------------------------------------
const ukLicence = (p) => ({ geometry: box(1, 54), properties: { LICREF: 'CS001', LICSTATUS: 'Extant', EXPLO_OPR: 'Net Zero North Sea Storage Limited', PART_ORG_1: ' ', PART_ORG_2: null, LICSTARTDT: ms('2012-11-02'), LICDOCURL: 'https://www.nstauthority.co.uk/media/1472/cs001.pdf', ...p } });
const ukSite = (p) => ({ geometry: box(1.05, 54.05, 0.1), properties: { LICREF: 'CS001', STORENAME: 'Endurance', STORE_OPR: 'Net Zero North Sea Storage (NZNSS)', LICSTARTDT: ms('2012-06-11'), PMIT_APRV: 'Y', PMIT_ST_DT: ms('2024-12-09'), PMITDOCURL: 'https://www.nstauthority.co.uk/permit.pdf', ...p } });

test('UK: a site with a permit is Permitted, a licence is Exploring, and both are kept apart', () => {
  const r = uk([ukLicence()], [ukSite()]);
  const site = byName(r, 'Endurance'), licence = byName(r, 'CS001');
  assert.equal(site.stage, 'Permitted');
  assert.equal(site.licence, 'CS001');
  assert.equal(site.country, 'UK', 'the code the atlas uses, for the country filter');
  assert.equal(site.granted, '2024-12-09');
  assert.equal(site.operator, 'Net Zero North Sea Storage');
  assert.equal(site.url, 'https://www.nstauthority.co.uk/permit.pdf');
  assert.equal(licence.stage, 'Exploring');
  assert.equal(licence.granted, '2012-11-02');
  assert.notEqual(site.id, licence.id);
  assert.deepEqual([site.id, licence.id], ['uk-storage-endurance', 'uk-storage-cs001']);
});

test('UK: names and partners are tidied; sites without a permit and ended licences are left out', () => {
  const r = uk(
    [ukLicence({ LICREF: 'CS006', PART_ORG_1: 'EQUINOR NEW ENERGY LIMITED' }), ukLicence({ LICREF: 'CS002', LICSTATUS: 'Surrendered' })],
    [ukSite({ LICREF: 'CS004A', STORENAME: 'Hamilton CS' }), ukSite({ LICREF: 'CS009', STORENAME: 'Viking CS', PMIT_APRV: null })],
  );
  assert.deepEqual(r.features.map((f) => f.properties.name).sort(), ['CS006', 'Hamilton']);
  assert.equal(byName(r, 'CS006').partners, 'Equinor New Energy Limited');
  assert.equal('partners' in byName(uk([ukLicence()], []), 'CS001'), false);
});

// ---- Netherlands ---------------------------------------------------------------------------------
const nl = (p) => ({ geometry: box(4, 52), properties: { TYPE: 'STR', STATUS: 'EFFECTIVE', PRODUCT: 'CO2', LICENCE_NAME: 'P18-2', LICENCE_AREA_NAME: 'P18-2', URL: 'https://www.nlog.nl/x', ...p } });

test('Netherlands: storage permits and exploration areas in force; applied-for and other licences left out', () => {
  const r = netherlands([
    nl(), nl({ LICENCE_NAME: 'L04-A', LICENCE_AREA_NAME: 'L04-A' }),
    nl({ TYPE: 'EXP', LICENCE_NAME: 'K08a, K10a & K17a', LICENCE_AREA_NAME: 'K08a' }),
    nl({ STATUS: 'APPLIED', LICENCE_AREA_NAME: 'Q16-FA' }), nl({ PRODUCT: 'Hydrocarbons', LICENCE_AREA_NAME: 'K08b' }),
  ]);
  assert.deepEqual(r.features.map((f) => [f.properties.name, f.properties.stage]), [['Porthos (P18-2)', 'Permitted'], ['L04-A', 'Permitted'], ['K08a', 'Exploring']]);
  const p = byName(r, 'Porthos (P18-2)');
  assert.equal(p.id, 'eu-storage-p18-2');
  assert.equal(p.country, 'NL');
  assert.equal(p.licence, 'P18-2');
  assert.equal('operator' in p, false);
  assert.equal(byName(r, 'K08a').part, 'K08a, K10a & K17a');
});

// ---- Denmark -------------------------------------------------------------------------------------
test('Denmark: holders under the names the files use, the area name and one outline per licence', () => {
  const r = denmark([
    { licence: 'C2024/01', shapes: [{ geometry: box(10, 56), properties: { 'OmrÃ¥de': 'Gassum', Area: 'Gassum', IdCode: 'C2024/01', Operator: 'Wintershall', Partner: 'INEOS (20%) & Nordsøfonden (20%)', Status: 'Exploration' } }] },
    { licence: 'C2025/01', shapes: [{ geometry: box(9, 56), properties: { 'OmrÃ¥de': 'Thorning', Licens: 'C2025/01', 'OperatÃ¸r': 'Norne Thorning Storage ApS (80 %)', Deltager: 'Nordsøfonden (20 %)' } }] },
    { licence: 'C2023/02', shapes: [{ geometry: box(4, 56), properties: { Prospekt: 'HW_Jurassic 4' } }, { geometry: box(5, 56), properties: { Prospekt: 'HE_Chalk 4' } }, { geometry: null, properties: {} }] },
  ]);
  assert.deepEqual(r.problems, []);
  const gassum = byName(r, 'Gassum');
  assert.equal(gassum.id, 'dk-storage-c2024-01');
  assert.equal(gassum.licence, 'C2024/01');
  assert.equal(gassum.stage, 'Exploring');
  assert.equal(gassum.operator, 'Wintershall');
  assert.equal(gassum.partners, 'INEOS (20 %), Nordsøfonden (20 %)');
  assert.equal(byName(r, 'Thorning').operator, 'Norne Thorning Storage ApS (80 %)');
  const offshore = r.features.find((f) => f.properties.licence === 'C2023/02');
  assert.equal(offshore.geometry.type, 'MultiPolygon');
  assert.equal(offshore.geometry.coordinates.length, 2);
  assert.match(offshore.properties.operator, /TotalEnergies/);
});

test('Denmark: a licence with its map in two files is one area', () => {
  const file = (x) => ({ licence: 'C2024/01', shapes: [{ geometry: box(x, 56), properties: { Operator: 'Wintershall', Area: 'Gassum' } }] });
  const r = denmark([file(10), file(11)]);
  assert.equal(r.features.length, 1);
  assert.equal(r.features[0].geometry.coordinates.length, 2);
});

test('Denmark: a new licence without a readable holder is shown and reported', () => {
  const r = denmark([{ licence: 'C2027/01', shapes: [{ geometry: box(8, 57), properties: { 'OmrÃ¥de': 'Lisa' } }] }]);
  assert.equal(byName(r, 'Lisa').stage, 'Exploring');
  assert.equal('operator' in byName(r, 'Lisa'), false);
  assert.match(r.problems.join(), /C2027\/01.*holder/);
  // a file without any outline is a problem too, not an area
  const none = denmark([{ licence: 'C2027/02', shapes: [{ geometry: null, properties: {} }] }]);
  assert.equal(none.features.length, 0);
  assert.match(none.problems.join(), /C2027\/02.*outline/);
});

// ---- the hand-kept list --------------------------------------------------------------------------
test('the hand-kept list: Sleipner and Snøhvit store without tonnes, Greensand has its permit', () => {
  const r = { features: handSites() };
  for (const [name, since, field] of [['Sleipner', '1996', 'no-field-43457'], ['Snøhvit', '2008', 'no-field-2053062']]) {
    const p = byName(r, name);
    assert.equal(p.stage, 'Storing');
    assert.equal(p.since, since);
    assert.equal(p.field.id, field);
    assert.match(p.note, /own gas/);
    assert.equal('stored' in p, false);
    assert.equal('months' in p, false);
  }
  assert.equal(byName(r, 'Greensand').stage, 'Permitted');
  assert.equal('since' in byName(r, 'Greensand'), false);
});

test('every line of the hand-kept list has a link to its source', () => {
  for (const [k, v] of [...HAND_SITES.map((s) => [s.name, s]), ...Object.entries(LICENCES)]) assert.match(v.source ?? '', /^https:\/\//, k);
});

// ---- the four countries together -----------------------------------------------------------------
const area = (country, id) => ({ type: 'Feature', geometry: box(1, 1), properties: { id, country, stage: 'Exploring' } });
const areas = (country, n) => Array.from({ length: n }, (_, i) => area(country, `${country}-${i}`));

test('a country that fails keeps its last published areas and is reported; the others are updated', () => {
  const r = combine({ NO: { features: [area('NO', 'new')], problems: [] }, UK: { error: new Error('HTTP 500') } }, [area('NO', 'old'), area('UK', 'a'), area('UK', 'b')]);
  assert.deepEqual(r.features.map((f) => f.properties.id), ['new', 'a', 'b']);
  assert.deepEqual(r.problems, ['UK: HTTP 500 (keeps its last published areas)']);
});

test('a country that fails with nothing published before is left out and reported', () => {
  const r = combine({ NO: { features: [area('NO', 'n')], problems: [] }, DK: { error: new Error('no link') } }, []);
  assert.deepEqual(r.features.map((f) => f.properties.id), ['n']);
  assert.deepEqual(r.problems, ['DK: no link (nothing published before)']);
});

test('far fewer areas than last time, or none, counts as a failure of that country', () => {
  const r = combine({ NO: { features: areas('NO', 6), problems: [] }, NL: { features: [], problems: [] }, UK: { features: areas('UK', 7), problems: [] } }, [...areas('NO', 10), ...areas('NL', 2), ...areas('UK', 10)]);
  const count = (c) => r.features.filter((f) => f.properties.country === c).length;
  assert.deepEqual([count('NO'), count('NL'), count('UK')], [10, 2, 7]);
  assert.match(r.problems.join('\n'), /NO: areas fell from 10 to 6 .*\nNL: no areas/);
});

test('a reader’s own problems are passed on; all failing stops the build', () => {
  assert.deepEqual(combine({ DK: { features: [area('DK', 'd')], problems: ['C2027/01 has no readable holder'] } }, []).problems, ['DK: C2027/01 has no readable holder']);
  assert.throws(() => combine({ NO: { error: new Error('x') }, UK: { error: new Error('y') } }, [area('NO', 'a')]), /NO: x.*UK: y/s);
});

test('one id twice is a failure of that country only', () => {
  const r = combine({ NO: { features: [area('NO', 'n')], problems: [] }, DK: { features: [area('DK', 'd'), area('DK', 'd')], problems: [] } }, [area('DK', 'old')]);
  assert.deepEqual(r.features.map((f) => f.properties.id), ['n', 'old']);
  assert.match(r.problems.join(), /DK: .*twice: d \(keeps its last published areas\)/);
});
