import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIST_LIMIT, STORAGE_COLOR, longDate, measureText, missingText, repeatedText, spreadText, storageAlso, storageInView, storageMonths, storagePoint, storageTitle, storageWhat, storedText, yearsTitle } from '../shared/storageCore.ts';
import { OWN_CREDITS } from '../src/lib/creditsCore.ts';
import { niceName } from '../shared/names.ts';
import { INTERACTIVE_LAYERS, firstPick } from '../src/map/pickCore.ts';
import { PIPE_COLORS } from '../src/config/colors.ts';
import { ATLAS_LAYERS, COLORS, dotColor, drawFeatures } from '../shared/ogCore.mjs';
import { describeFeature } from '../shared/previewCore.mjs';
import { layerToShow, toggleOf } from '../src/app/layerPrefs.ts';

test('every area has a marker, at its own position', () => {
  assert.deepEqual(storagePoint({ at: [3.5, 60.4] }), { type: 'Point', coordinates: [3.5, 60.4] });
  assert.equal(storagePoint({}), null);
});

test('the words an area is also found by: licence, operator, the licence a Dutch area is part of', () => {
  assert.equal(storageAlso({ name: 'Northern Lights', licence: 'EL001', operator: 'Northern Lights JV DA' }), 'EL001 Northern Lights JV DA');
  assert.equal(storageAlso({ name: 'K08a', licence: 'K08a', part: 'K08a, K10a & K17a' }), 'K08a, K10a & K17a');
  assert.equal(storageAlso({ name: 'Sleipner' }), '');
});

const hit = (...ids) => firstPick(ids, INTERACTIVE_LAYERS, (id) => id);

test('a click on a permitted site inside a licence opens the site', () => {
  assert.equal(hit('storage-exploring-fill', 'licences-fill', 'storage-sites-fill'), 'storage-sites-fill');
  assert.equal(hit('fields-fill', 'storage-sites-fill'), 'storage-sites-fill', 'also in the emptied gas field it lies in');
});

test('a click on a field in an exploration area opens the field; on a marker, the storage', () => {
  assert.equal(hit('storage-exploring-fill', 'fields-fill'), 'fields-fill');
  assert.equal(hit('storage-exploring-fill', 'licences-fill'), 'storage-exploring-fill');
  assert.equal(hit('flaring-circle', 'emissions-circle', 'storage-marker'), 'storage-marker');
  assert.equal(hit('facilities-icon', 'storage-marker'), 'storage-marker', 'drawn on top of the Sleipner platform');
  assert.equal(hit('fields-fill', 'facilities-icon', 'storage-recovery-marker'), 'storage-recovery-marker', 'an oil recovery diamond lies on its field');
  assert.equal(hit('storage-recovery-marker', 'storage-marker'), 'storage-marker', 'the circles are drawn on top');
  assert.equal(hit('basemap-roads'), undefined);
});

test('CO₂ pipelines and storage have one colour, on the map and in link previews', () => {
  assert.equal(PIPE_COLORS['Co2 injection'], STORAGE_COLOR);
  assert.equal(COLORS.pipe['Co2 injection'], STORAGE_COLOR);
  assert.equal(COLORS.storage, STORAGE_COLOR);
});

test('opening storage from the search switches its own layer on', () => {
  assert.equal(toggleOf('storage'), 'storage');
});

test('a CO₂ pipeline is drawn with the storage: opening one does not switch all pipelines on', () => {
  const co2 = { kind: 'pipeline', medium: 'Co2 injection' };
  assert.equal(layerToShow(co2, { storage: true }), 'storage');
  assert.equal(layerToShow(co2, { storage: false }), 'pipelines');
  assert.equal(layerToShow({ kind: 'pipeline', medium: 'Gas' }, { storage: true }), 'pipelines');
  assert.equal(layerToShow({ kind: 'storage' }, { storage: false }), 'storage');
});

test('a link preview’s picture reads the storage from the tiles, and its card has the storage colour', () => {
  for (const layer of ['storage', 'storagepoints', 'fields']) assert.ok(ATLAS_LAYERS.includes(layer), layer);
  assert.equal(dotColor({ kind: 'storage' }), STORAGE_COLOR);
  assert.equal(dotColor({ kind: 'field', hc: 'gas' }), COLORS.hc.GAS);
  assert.equal(dotColor({}), COLORS.accent);
});

test('a link preview says what the place is', () => {
  const row = ['no-storage-el001', 'Northern Lights', 'storage', 'no', [3.2, 60.2, 3.9, 60.6], 'NO', 'Storing', 0, 'storage', 'EL001 Northern Lights JV DA'];
  const d = describeFeature(row, { kind: 'storage', name: 'Northern Lights', country: 'NO', stage: 'Storing', operator: 'Northern Lights JV DA' });
  assert.equal(d.title, 'Northern Lights – CO₂ storage site, Norway');
  assert.match(d.description, /^CO₂ storage site in Norway – storing\. Operated by Northern Lights JV DA\./);
  assert.equal(d.card.kicker, 'CO₂ storage site · Norway');
  const x = describeFeature(['no-storage-exl005', 'EXL005', 'storage', 'no', [5, 57, 6, 58], 'NO', 'Exploring', 0, 'storage']);
  assert.equal(x.title, 'EXL005 – CO₂ exploration area, Norway');
});

test('a link preview’s picture shows the area that was shared, and no other', () => {
  const square = { layer: 'storage', type: 3, parts: [[[0, 0], [50, 0], [50, 50], [0, 0]]], props: { id: 'no-storage-el001' } };
  const point = { layer: 'storagepoints', type: 1, parts: [[[600, 300]]], props: { id: 'no-storage-sleipner' } };
  const on = drawFeatures([square], 6, 'no-storage-el001');
  assert.equal(on.found, true);
  assert.ok(on.top.includes(STORAGE_COLOR));
  assert.ok(drawFeatures([point], 6, 'no-storage-sleipner').top.includes(STORAGE_COLOR));
  assert.equal(drawFeatures([square, point], 6, 'no-field-1').base, '');
});

const pt = (id, p, at = [3, 60]) => ({ geometry: { type: 'Point', coordinates: at }, properties: { id, kind: 'storage', country: 'NO', region: 'no', ...p } });
const everywhere = { inView: () => true, country: null };

test('the list: storing first, the most stored on top, then permitted by name; exploration areas are only counted', () => {
  const { sites, exploring } = storageInView([
    pt('p2', { name: 'Porthos (P18-2)', stage: 'Permitted' }),
    pt('s2', { name: 'Snøhvit', stage: 'Storing', since: '2008' }),
    pt('x1', { name: 'EXL002', stage: 'Exploring' }),
    pt('e', { name: 'Endurance', stage: 'Permitted' }),
    pt('s1', { name: 'Sleipner', stage: 'Storing', since: '1996' }),
    pt('nl', { name: 'Northern Lights', stage: 'Storing', stored: 252304, since: '2025-08' }),
    pt('nl', { name: 'Northern Lights', stage: 'Storing', stored: 252304, since: '2025-08' }), // once more from the next tile
    pt('x1', { name: 'EXL002', stage: 'Exploring' }),
    pt('x2', { name: 'EXL004', stage: 'Exploring' }),
  ], everywhere);
  assert.deepEqual(sites.map((x) => x.id), ['nl', 's1', 's2', 'e', 'p2']);
  assert.equal(exploring, 2);
  assert.deepEqual({ lon: sites[0].lon, lat: sites[0].lat, region: sites[0].region }, { lon: 3, lat: 60, region: 'no' });
});

test('the list holds what is in view, and only the country in focus', () => {
  const points = [pt('a', { name: 'A', stage: 'Storing' }), pt('b', { name: 'B', stage: 'Permitted', country: 'UK' }, [1, 54]), pt('c', { name: 'C', stage: 'Exploring', country: 'UK' }, [1, 54])];
  assert.deepEqual(storageInView(points, { inView: (x, y) => y > 59, country: null }), { sites: storageInView([points[0]], everywhere).sites, more: 0, exploring: 0 });
  const uk = storageInView(points, { inView: () => true, country: 'UK' });
  assert.deepEqual([uk.sites.map((x) => x.id), uk.exploring], [['b'], 1]);
});

test('the list follows the countries chosen in Layers, as the map does', () => {
  const points = [pt('a', { name: 'A', stage: 'Storing' }), pt('b', { name: 'B', stage: 'Permitted', country: 'UK' }), pt('c', { name: 'C', stage: 'Exploring', country: 'DK' })];
  const list = (countries, country = null) => { const r = storageInView(points, { inView: () => true, country, countries }); return [r.sites.map((x) => x.id), r.exploring]; };
  assert.deepEqual(list(['UK', 'DK']), [['b'], 1]);
  assert.deepEqual(list([]), [['a', 'b'], 1], 'none chosen: all');
  assert.deepEqual(list(['NO'], 'UK'), [[], 0]);
});

test('no storage in the published data yet: an empty list, no error', () => {
  assert.deepEqual(storageInView([], everywhere), { sites: [], more: 0, exploring: 0 });
});

test('what a site has stored: tonnes only where they are published', () => {
  assert.equal(storedText({ stored: 252304, since: '2025-08' }), '252,304 t since Aug 2025');
  assert.equal(storedText({ since: '1996' }), 'since 1996');
  assert.equal(storedText({}), '');
});

test('a month without a figure is a gap in the chart, a month of 0 is 0', () => {
  assert.deepEqual(storageMonths({ from: '2025-11', t: [7653, 0, null, 12] }), [
    { month: 'Nov 2025', t: 7653 }, { month: 'Dec 2025', t: 0 }, { month: 'Jan 2026', t: null }, { month: 'Feb 2026', t: 12 },
  ]);
  assert.deepEqual(storageMonths(undefined), []);
});

test('the title carries the licence number, once', () => {
  assert.equal(storageTitle({ name: 'Northern Lights', licence: 'EL001' }), 'Northern Lights (EL001)');
  assert.equal(storageTitle({ name: 'Porthos (P18-2)', licence: 'P18-2' }), 'Porthos (P18-2)');
  assert.equal(storageTitle({ name: 'EXL005', licence: 'EXL005' }), 'EXL005');
  assert.equal(storageTitle({ name: 'Sleipner' }), 'Sleipner');
});

test('dates are written out', () => {
  assert.equal(longDate('2019-01-11'), '11 January 2019');
  assert.equal(longDate('2025-08'), 'August 2025');
  assert.equal(longDate('1996'), '1996');
  assert.equal(longDate(undefined), null);
});

test('Dutch platform codes in a permit’s name stay in capitals', () => {
  assert.equal(niceName('K14-FAFC'), 'K14-FAFC');
  assert.equal(niceName('L10-ALBE'), 'L10-ALBE');
});

test('About the data credits each of the four regulators, and the register of the rest of the world', () => {
  const credits = OWN_CREDITS.storage;
  assert.deepEqual(credits.map((c) => c.name), ['Norwegian Offshore Directorate', 'North Sea Transition Authority', 'NLOG', 'Danish Energy Agency', 'London Register of Subsurface CO₂ Storage']);
  assert.deepEqual(credits.map((c) => c.licence), ['NLOD 2.0', 'OGL v3', undefined, undefined, 'CC BY 4.0']);
});

// --- the rest of the world: projects of the London Register -------------------------------------------

test('the list: storing, then oil recovery, then permitted; the most a year on top, Northern Lights’ tonnes among them', () => {
  const { sites, exploring } = storageInView([
    pt('e', { name: 'Endurance', stage: 'Permitted' }),
    pt('d', { name: 'Denver Unit', stage: 'Oil recovery', latest: 6.77, year: 2024 }),
    pt('b', { name: 'Santos Basin', stage: 'Oil recovery', latest: 19.61, year: 2025 }),
    pt('s', { name: 'Sleipner', stage: 'Storing', since: '1996' }),
    pt('i', { name: 'Glacier', stage: 'Storing', latest: 0.026, year: 2024, since: '2022' }),
    pt('n', { name: 'Northern Lights', stage: 'Storing', stored: 252304, since: '2025-08' }),
    pt('g', { name: 'Gorgon', stage: 'Storing', latest: 1.33, year: 2024, since: '2019' }),
  ], everywhere);
  assert.deepEqual(sites.map((x) => x.id), ['g', 'n', 'i', 's', 'b', 'd', 'e']);
  assert.equal(exploring, 0, 'oil recovery is no exploration area');
  assert.deepEqual([sites[0].latest, sites[0].year], [1.33, 2024]);
});

test('the list has at most ten of each kind and counts the rest', () => {
  assert.equal(LIST_LIMIT, 10);
  const many = (stage, n) => Array.from({ length: n }, (_, i) => pt(`${stage}${i}`, { name: `${stage} ${i}`, stage, latest: n - i, year: 2024 }));
  const { sites, more } = storageInView([...many('Oil recovery', 28), ...many('Storing', 12), ...many('Permitted', 10)], everywhere);
  assert.deepEqual(['Storing', 'Oil recovery', 'Permitted'].map((k) => sites.filter((s) => s.stage === k).length), [10, 10, 10]);
  assert.equal(more, 20);
  assert.equal(sites.filter((s) => s.stage === 'Oil recovery').at(-1).latest, 19, 'the largest are kept');
});

test('a yearly figure is named with its year, not as a sum', () => {
  assert.equal(storedText({ latest: 1.330994, year: 2024, since: '2019' }), '1.3 Mt in 2024');
  assert.equal(storedText({ latest: 0.002569, year: 2024, since: '2024' }), '2.6 kt in 2024');
});

test('a project is found by its field, its plant and its operator', () => {
  assert.equal(storageAlso({ name: 'Denver Unit', operator: 'Occidental', field: { id: 'x', name: 'Wasson' } }), 'Occidental Wasson');
  assert.equal(storageAlso({ name: 'Quest', operator: 'Shell Canada', plant: { id: 'x', name: 'Shell Scotford Upgrader' } }), 'Shell Canada Shell Scotford Upgrader');
  assert.equal(storageAlso({ name: 'Rangely', field: { id: 'x', name: 'Rangely' } }), '');
});

test('oil recovery says what its figure measures; storage needs no such sentence', () => {
  const text = (measure, more = {}) => measureText({ stage: 'Oil recovery', measure, ...more });
  assert.equal(text('net'), 'The figure is the CO₂ that stayed underground.');
  assert.equal(text('gross'), 'The figure is the CO₂ pumped down. The source does not say how much came back up with the oil.');
  assert.equal(text('unknown'), 'The source does not say whether all of it stayed underground.');
  assert.equal(text('net', { mixed: true }), 'The figure is the CO₂ that stayed underground. Some earlier years measure something else, so the total is a mix.');
  assert.equal(measureText({ stage: 'Storing', measure: 'net' }), null);
  assert.equal(measureText({ stage: 'Storing' }), null, 'the North Sea sites have none');
});

test('the chart is headed by what its bars are', () => {
  assert.equal(yearsTitle({ stage: 'Storing', measure: 'net' }), 'Stored');
  assert.equal(yearsTitle({ stage: 'Oil recovery', measure: 'net' }), 'Stayed underground');
  assert.equal(yearsTitle({ stage: 'Oil recovery', measure: 'gross' }), 'Pumped into the field');
  assert.equal(yearsTitle({ stage: 'Oil recovery', measure: 'unknown' }), 'Every year');
  assert.equal(yearsTitle({ stage: 'Oil recovery', measure: 'net', mixed: true }), 'Every year');
});

test('in the list Northern Lights’ tonnes are written as the others are', () => {
  assert.equal(storedText({ stored: 252304, since: '2025-08' }, true), '252 kt since Aug 2025');
  assert.equal(storedText({ since: '1996' }, true), 'since 1996');
});

test('years spread from a total are named in runs', () => {
  assert.equal(spreadText([2016, 2017, 2018, 2019, 2021, 2024, 2025]), 'The years 2016–2019, 2021 and 2024–2025 are worked out from published totals, spread evenly between them.');
  assert.equal(spreadText([2013, 2014]), 'The years 2013–2014 are worked out from published totals, spread evenly between them.');
  assert.equal(spreadText([2024]), 'The year 2024 is worked out from published totals.');
  assert.equal(spreadText([]), null);
  assert.equal(spreadText(undefined), null);
});

test('a link preview tells oil recovery from storage, and gives the figure', () => {
  const p = { kind: 'storage', name: 'Denver Unit', country: 'US', stage: 'Oil recovery', operator: 'Occidental', latest: 6.766, year: 2024 };
  const d = describeFeature(['us-storage-denver-unit', 'Denver Unit', 'storage', 'us', [-103, 33, -102, 34], 'US', 'Oil recovery', 0, 'storage', 'Occidental Wasson'], p);
  assert.equal(d.title, 'Denver Unit – oil recovery with CO₂, United States');
  assert.match(d.description, /^Oil recovery with CO₂ in the United States\. Operated by Occidental\. 6\.8 Mt of CO₂ in 2024\./);
  assert.deepEqual(d.card, { kicker: 'Oil recovery with CO₂ · United States', name: 'Denver Unit', line: '6.8 Mt in 2024 · Occidental' });
  const g = describeFeature(null, { ...p, name: 'Gorgon', country: 'AU', stage: 'Storing', operator: 'Chevron', latest: 1.33 });
  assert.match(g.description, /^CO₂ storage site in Australia\. Operated by Chevron\. 1\.3 Mt of CO₂ in 2024\./);
});

test('a figure repeated year after year is given as a yearly size, not as one year’s figure', () => {
  assert.equal(storedText({ latest: 0.8, year: 2024, typical: true }), '800 kt a year');
  assert.equal(repeatedText([2013, 2014, 2015]), 'For the years 2013–2015 the register repeats a figure year after year. It was not measured each year.');
  assert.equal(repeatedText(undefined), null);
  assert.equal(yearsTitle({ stage: 'Oil recovery', measure: 'gross', typical: true }), 'Every year');
  const p = { id: 'a', name: 'A', stage: 'Oil recovery', latest: 0.8, year: 2024, typical: true };
  const { sites } = storageInView([{ geometry: { type: 'Point', coordinates: [54, 24] }, properties: p }], { inView: () => true, country: null });
  assert.equal(storedText(sites[0], true), '800 kt a year');
});

test('a link preview gives a repeated figure as a yearly size too', () => {
  const d = describeFeature(['me-storage-al-reyadah', 'Al Reyadah', 'storage', 'me', [54, 24, 55, 25], 'AE', 'Oil recovery', 0, 'storage', ''], { kind: 'storage', stage: 'Oil recovery', latest: 0.8, year: 2024, typical: true });
  assert.match(d.description, /800 kt of CO₂ a year\./);
  assert.match(d.card.line, /^800 kt a year/);
});

test('years without a figure are named, and that the total leaves them out', () => {
  assert.equal(missingText({ years: { from: 2010, mt: [1, 1, null, null, 2] }, total: 4 }), 'There are no figures for 2012–2013; the total leaves them out.');
  assert.equal(missingText({ years: { from: 2010, mt: [1, null, 2] } }), 'There are no figures for 2011.');
  assert.equal(missingText({ years: { from: 2010, mt: [1, 1] }, total: 2 }), null);
});

test('a project’s own words on its figure go before the general ones', () => {
  assert.equal(measureText({ stage: 'Oil recovery', measure: 'gross', says: 'INA says so.' }), 'INA says so.');
  assert.equal(measureText({ stage: 'Oil recovery', measure: 'unknown', mixed: true, typical: true }), 'The source does not say whether all of it stayed underground. Some earlier years measure something else.', 'there is no total to mix');
});

test('Save and Share call each kind by its own name', () => {
  assert.deepEqual(['Storing', 'Permitted', 'Oil recovery', 'Exploring'].map((stage) => storageWhat({ stage })), ['CO₂ storage site', 'CO₂ storage site', 'oil recovery project', 'CO₂ exploration area']);
});
