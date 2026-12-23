import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_COLOR, longDate, storageAlso, storageInView, storageMonths, storagePoint, storageTitle, storedText } from '../shared/storageCore.ts';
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
  assert.deepEqual(storageInView(points, { inView: (x, y) => y > 59, country: null }), { sites: storageInView([points[0]], everywhere).sites, exploring: 0 });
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
  assert.deepEqual(storageInView([], everywhere), { sites: [], exploring: 0 });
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

test('About the data credits each of the four regulators', () => {
  const credits = OWN_CREDITS.storage;
  assert.deepEqual(credits.map((c) => c.name), ['Norwegian Offshore Directorate', 'North Sea Transition Authority', 'NLOG', 'Danish Energy Agency']);
  assert.deepEqual(credits.map((c) => c.licence), ['NLOD 2.0', 'OGL v3', undefined, undefined]);
});
