import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawBasemap, placeLabels, project, fitZoom, viewOf, toImage, tilesFor, countryBbox, drawFeatures, composeSvg, dotColor, fitText, bubbleRadius, BASE, W, H, BAND, SCALE } from '../shared/ogCore.mjs';
import { targetQuery, previewTarget } from '../shared/previewCore.mjs';

test('project: Web Mercator at zoom 0', () => {
  assert.deepEqual(project(-180, 0), [0, 128]);
  assert.deepEqual(project(0, 0), [128, 128]);
  assert.ok(project(0, 85.0511)[1] < 0.01);
});

test('fitZoom: a field fills the map, a point gets the point zoom, the world zoom 1', () => {
  const sverdrup = [2.418, 58.658, 2.79, 58.923];
  const z = fitZoom(sverdrup);
  assert.ok(z >= 8 && z <= 10, String(z));
  assert.equal(fitZoom([2.8, 60.5, 2.8, 60.5]), 9);
  assert.equal(fitZoom([-180, -60, 180, 80]), 1);
});

test('viewOf puts the box in the middle of the map part', () => {
  const bbox = [2.418, 58.658, 2.79, 58.923];
  const v = viewOf(bbox);
  const [x, y] = toImage(v, (bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2);
  assert.ok(Math.abs(x - W / 2) < 40, String(x));
  assert.ok(Math.abs(y - (H - BAND) / 2) < 40, String(y));
  // both corners inside the picture
  for (const [lon, lat] of [[bbox[0], bbox[3]], [bbox[2], bbox[1]]]) {
    const [px, py] = toImage(v, lon, lat);
    assert.ok(px > 0 && px < W && py > 0 && py < H - BAND, `${px},${py}`);
  }
});

test('tilesFor covers the picture and wraps around the date line', () => {
  const v = viewOf([179, -17, 179, -17], 6);
  const t = tilesFor(v);
  const minL = Math.min(...t.map((x) => x.left)), maxR = Math.max(...t.map((x) => x.left + x.size));
  const minT = Math.min(...t.map((x) => x.top)), maxB = Math.max(...t.map((x) => x.top + x.size));
  assert.ok(minL <= 0 && maxR >= W && minT <= 0 && maxB >= H, JSON.stringify({ minL, maxR, minT, maxB }));
  assert.ok(t.every((x) => x.x >= 0 && x.x < 64 && x.y >= 0 && x.y < 64));
  assert.ok(t.some((x) => x.x === 0) && t.some((x) => x.x === 63), 'both sides of 180°');
  // the atlas tiles stop at zoom 10: bigger tiles, fewer of them
  const deep = viewOf([2.6, 58.8, 2.6, 58.8], 12);
  assert.ok(tilesFor(deep, 10).every((x) => x.size === 256 * 4 * SCALE));
});

test('countryBbox: the main part when a country straddles the world', () => {
  const us = { type: 'MultiPolygon', coordinates: [
    [[[-125, 25], [-67, 25], [-67, 49], [-125, 49], [-125, 25]]],
    [[[-170, 52], [-140, 52], [-140, 71], [-170, 71], [-170, 52]]],
  ] };
  assert.deepEqual(countryBbox(us), [-125, 25, -67, 49]);
  // Norway without Svalbard, Denmark with its islands
  const no = { type: 'MultiPolygon', coordinates: [
    [[[5, 58], [31, 58], [31, 71], [5, 71], [5, 58]]],
    [[[10, 76.5], [27, 76.5], [27, 80.7], [10, 80.7], [10, 76.5]]],
  ] };
  assert.deepEqual(countryBbox(no), [5, 58, 31, 71]);
  const dkIslands = { type: 'MultiPolygon', coordinates: [
    [[[8, 54.5], [10.5, 54.5], [10.5, 57.8], [8, 57.8], [8, 54.5]]],
    [[[11, 54.6], [12.7, 54.6], [12.7, 56.1], [11, 56.1], [11, 54.6]]],
  ] };
  assert.deepEqual(countryBbox(dkIslands), [8, 54.5, 12.7, 57.8]);
  const dk = { type: 'Polygon', coordinates: [[[8, 54.5], [12.7, 54.5], [12.7, 57.8], [8, 57.8], [8, 54.5]]] };
  assert.deepEqual(countryBbox(dk), [8, 54.5, 12.7, 57.8]);
});

test('drawFeatures highlights the shared feature and draws it last', () => {
  const sq = [[[100, 100], [200, 100], [200, 200], [100, 200], [100, 100]]];
  const feats = [
    { layer: 'fields', type: 3, parts: sq, props: { id: 'a', hc: 'OIL' } },
    { layer: 'fields', type: 3, parts: sq, props: { id: 'b', hc: 'GAS' } },
    { layer: 'pipelines', type: 2, parts: [[[0, 0], [50, 50]]], props: { id: 'p', medium: 'Gas' } },
    { layer: 'fieldpoints', type: 1, parts: [[[150, 150]]], props: { id: 'a', hc: 'OIL', oe12: 38.6 } },
  ];
  const { base, top, found } = drawFeatures(feats, 9, 'a');
  assert.ok(found);
  assert.match(top, /stroke="#fff" stroke-width="3"/);
  assert.doesNotMatch(base, /stroke="#fff" stroke-width="3"/);
  assert.match(base, /#ef4444/);
  assert.match(base + top, /<circle cx="150" cy="150" r="\d+/);
  assert.equal(drawFeatures(feats, 9, 'zzz').found, false);
  assert.ok(bubbleRadius(38.6, 8) > bubbleRadius(38.6, 4));
});

test('composeSvg escapes the card and fits long names', () => {
  const svg = composeSvg({ kicker: 'Oil field · Norway', title: 'A <b> & "c"', line: 'x'.repeat(300) });
  assert.match(svg, /A &lt;b&gt; &amp; &quot;c&quot;/);
  assert.match(svg, /x+…<\/text>/);
  assert.match(svg, /OIL FIELD · NORWAY/);
  assert.match(svg, /© OpenStreetMap contributors © CARTO/);
  assert.equal(fitText('short', 20, 500), 'short');
  assert.equal(fitText('665 kboe/d · operator Equinor Energy AS · on stream 2019', 24, 500), '665 kboe/d · operator Equinor Energy AS');
});

test('names and tanker marks can be read on the dark map, the words on the dark card', async () => {
  const { COLORS } = await import('../shared/ogCore.mjs');
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const c of [COLORS.text, COLORS.muted, COLORS.accent]) assert.ok(contrast(c, COLORS.card) >= 4.5, c);
  for (const c of [BASE.label, BASE.country]) for (const on of [BASE.land, BASE.water]) assert.ok(contrast(c, on) >= 4.5, `${c} on ${on}`);
  for (const c of Object.keys(COLORS.vessel)) assert.ok(contrast(dotColor({ vessel: { c } }), BASE.water) >= 2, c);
});

test('targetQuery is the inverse of previewTarget', () => {
  for (const q of ['id=no-field-26376286', 'id=ais-257123000', 'company=equinor', 'report=NO', 'report=b:permian', 'where=c:NO']) {
    assert.equal(targetQuery(previewTarget(new URLSearchParams(q))), q);
  }
});

test('drawBasemap and placeLabels', () => {
  const sq = [[[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]];
  const svg = drawBasemap([
    { layer: 'water', type: 3, parts: sq, props: { kind: 'ocean' } },
    { layer: 'boundaries', type: 2, parts: [[[0, 0], [10, 10]]], props: { kind_detail: 2 } },
    { layer: 'boundaries', type: 2, parts: [[[0, 0], [20, 20]]], props: { kind_detail: 4 } },
    { layer: 'roads', type: 2, parts: [[[0, 0], [30, 30]]], props: { kind_detail: 'motorway' } },
  ], 8);
  assert.match(svg, /fill="#2c353c"/);
  assert.match(svg, /M0 0L10 10/);
  assert.doesNotMatch(svg, /M0 0L20 20/);
  assert.match(svg, /M0 0L30 30/);
  const labels = placeLabels([
    { x: 300, y: 200, props: { kind: 'locality', name: 'Stavanger', min_zoom: 6, population_rank: 9 } },
    { x: 305, y: 202, props: { kind: 'locality', name: 'Sandnes', min_zoom: 6, population_rank: 8 } },
    { x: 600, y: 560, props: { kind: 'locality', name: 'Under the card', min_zoom: 1, population_rank: 12 } },
    { x: 800, y: 100, props: { kind: 'locality', name: 'Tiny', min_zoom: 12, population_rank: 1 } },
  ], 8);
  assert.match(labels, /Stavanger/);
  assert.doesNotMatch(labels, /Sandnes/, 'overlaps Stavanger');
  assert.doesNotMatch(labels, /Under the card/);
  assert.doesNotMatch(labels, /Tiny/);
});

test('a company: its fields from the companies files, framed where most of its production is', async () => {
  const { companyFields, coreBbox } = await import('../shared/previewData.mjs');
  const files = [
    { companies: [{ name: 'Equinor Energy AS', fields: [{ id: 'f1', share: 50, oe12: 40, hc: 'OIL' }, { id: 'f2', share: 100, oe12: 4, hc: 'GAS' }] }, { name: 'Aker BP ASA', fields: [{ id: 'f1', share: 50, oe12: 40 }] }] },
    { companies: [{ name: 'Equinor UK Limited', fields: [{ id: 'f3', share: 10, oe12: 5, hc: 'OIL' }] }] },
    { companies: [{ name: 'Equinor Brasil', fields: [{ id: 'f4', share: 10, oe12: 1, hc: 'OIL' }] }] },
  ];
  const search = JSON.stringify([
    ['f1', 'A', 'field', 'no', [2, 58, 3, 59], 'NO', '', 40],
    ['f2', 'B', 'field', 'no', [4, 60], 'NO', '', 4],
    ['f3', 'C', 'field', 'uk', [1, 57, 1.2, 57.2], 'UK', '', 5],
    ['f4', 'D', 'field', 'br', [-40, -22, -39, -21], 'BR', '', 1],
  ]);
  const fields = companyFields(files, 'equinor', search);
  assert.deepEqual(fields.map((f) => f.id), ['f1', 'f2', 'f3', 'f4']);
  assert.equal(fields[0].eq, 20);
  // the largest field and its neighbours within 1000 km (f2 in Norway, f3 in the UK) – not Brazil; at least 4° × 2.5°
  const b = coreBbox(fields);
  assert.deepEqual(b.map((v) => Math.round(v * 100) / 100), [0.55, 57.1, 4.55, 60]);
  assert.deepEqual(coreBbox([fields[0]]), [0.5, 57.25, 4.5, 59.75]);
});
