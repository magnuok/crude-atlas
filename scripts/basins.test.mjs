import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASINS, basinOf, subunitIds } from './basins.mjs';

const pt = (id, name, oe12, lon = -101.9, lat = 32) => ({ id, name, oe12, lon, lat });

test('assets and Texas operator units sit inside the whole field with the same stem', () => {
  const out = subunitIds([
    pt('trend', 'Spraberry Trend', 200),
    pt('oxy', 'Spraberry (Trend Area) - Oxyrock Operating', 10, -101.8),
    pt('oxy-asset', 'Spraberry (Trend Area) - Oxyrock Operating Oil and Gas Asset', 12, -101.8),
    pt('apache-asset', 'Spraberry (Trend Area) - Apache Corporation Oil and Gas Asset', 8, -101.95),
  ]);
  assert.equal(out.get('oxy'), 'trend');
  assert.ok(out.has('oxy-asset'));
  assert.equal(out.get('apache-asset'), 'trend');
  assert.equal(out.has('trend'), false);
});

test('an operator unit is never a part of another operator unit', () => {
  const out = subunitIds([
    pt('a', 'Briscoe Ranch (Eagleford) - Javelin Energy Partners Mgmt', 5),
    pt('b', 'Briscoe Ranch (Eagleford) - Ineos Usa Oil & Gas', 4),
    pt('a-asset', 'Briscoe Ranch (Eagleford) - Javelin Energy Partners Mgmt Oil and Gas Asset', 3),
  ]);
  assert.equal(out.has('a'), false);
  assert.equal(out.has('b'), false);
  assert.ok(out.has('a-asset'));
});

test('one operator’s unit without brackets is not the whole of the others either', () => {
  // the 17 kboe/d of Diversified Production once hid 24 Marcellus units with 1.9 Mboe/d
  const out = subunitIds([
    pt('div', 'Marcellus - Diversified Production', 1),
    pt('div-asset', 'Marcellus - Diversified Production Gas Asset', 1),
    pt('eqt', 'Marcellus - Eqt Prod Oil and Gas Asset', 26),
  ]);
  assert.equal(out.has('eqt'), false);
  assert.equal(out.get('div-asset'), 'div');
});

test('fields far apart are not parts of each other', () => {
  const out = subunitIds([pt('trend', 'Spraberry Trend', 200), pt('x', 'Spraberry (Trend Area) - Far Away', 10, -95)]);
  assert.equal(out.size, 0);
});

test('a field near a border is in a basin of its own country', () => {
  const at = (country, lon, lat) => basinOf('me', lon, lat, country)?.id ?? null;
  // around the Gulf the boxes cut across the borders
  assert.equal(at('SA', 49.3, 28.4), 'ghawar', 'Zuluf');
  assert.equal(at('SA', 49.7, 28.4), 'ghawar', 'Marjan');
  assert.equal(at('SA', 54.1, 22.6), 'ghawar', 'Shaybah');
  assert.equal(at('SA', 47.9, 28.4), 'ghawar', 'South Umm-Gudair');
  assert.equal(at('KW', 49, 28.5), 'basra-kuwait', 'Khafji');
  assert.equal(at('IR', 47.8, 31.3), 'zagros', 'Azadegan');
  assert.equal(at('IR', 46, 33.6), 'zagros', 'Tang-E-Bijar');
  assert.equal(at('IR', 51.3, 27.9), 'zagros', 'North Pars');
  assert.equal(at('QA', 50.9, 25.2), 'southpars', 'Dukhan');
  assert.equal(at('QA', 52.6, 25.1), 'southpars', 'Al Bunduq');
  assert.equal(at('AE', 54.4, 25.6), 'uae-oman', 'Fateh');
  // the Red Sea coast is no part of Egypt's basin, and Israel's gas is not Egypt's
  assert.equal(at('SA', 34.9, 28.2), null, 'Midyan');
  assert.equal(at('IL', 33.6, 33), 'eastmed', 'Leviathan');
  assert.equal(at('CY', 31.6, 33.5), 'eastmed', 'Cronos');
  // and these stay where they are
  assert.equal(at('SA', 49.3, 25.1), 'ghawar', 'Ghawar');
  assert.equal(at('BH', 50.6, 26), 'ghawar', 'Awali');
  assert.equal(at('IR', 52.1, 26.7), 'southpars', 'South Pars');
  assert.equal(at('IQ', 47.3, 30.4), 'basra-kuwait', 'Rumaila');
  assert.equal(at('IQ', 44.1, 35.7), 'kurdistan', 'Kirkuk');
  assert.equal(at('IR', 50.7, 30.3), 'zagros', 'Gachsaran');
  assert.equal(at('EG', 32.3, 33), 'nile', 'Zohr');
});

test('a basin without countries, or a feature without one, goes by the box', () => {
  assert.equal(basinOf('us', -101.8, 31.8, 'US').id, 'permian');
  assert.equal(basinOf('sa', -61.9, 10.2, 'TT').id, 'venezuela'); // one basin on both sides of the border
  assert.equal(basinOf('me', 50.7, 30.3).id, 'zagros');
  assert.equal(new Set(BASINS.map((b) => b.id)).size, BASINS.length);
});
