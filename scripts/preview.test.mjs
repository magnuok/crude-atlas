import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTarget } from '../shared/previewData.mjs';
import {
  cacheKey, isPreviewBot, previewTarget, findSearchRow, findLookupRecord, describeFeature, describeCompany,
  describeCountry, describeBasin, describeVessel, metaTags, niceName, kboed,
} from '../shared/previewCore.mjs';
import { versionOf } from '../shared/previewData.mjs';

const P = (q) => previewTarget(new URLSearchParams(q));

test('only link-preview fetchers get the previews', () => {
  for (const ua of [
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'facebookexternalhit/1.1 Facebot Twitterbot/1.0',
    'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
    'Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5 skype-url-preview@microsoft.com',
    'WhatsApp/2.23.20.0',
    'TelegramBot (like TwitterBot)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  ]) assert.ok(isPreviewBot(ua), ua);
  for (const ua of [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:132.0) Gecko/20100101 Firefox/132.0',
    '',
    null,
  ]) assert.ok(!isPreviewBot(ua), String(ua));
});

test('previewTarget reads the share links', () => {
  assert.deepEqual(P('id=no-field-26376286'), { kind: 'feature', id: 'no-field-26376286' });
  assert.deepEqual(P('id=ais-257123000'), { kind: 'vessel', mmsi: 257123000, id: 'ais-257123000' });
  assert.deepEqual(P('company=equinor'), { kind: 'company', id: 'equinor' });
  assert.deepEqual(P('report=NO'), { kind: 'report', country: 'NO' });
  assert.deepEqual(P('report=b:permian'), { kind: 'basin', id: 'permian' });
  assert.deepEqual(P('where=c:NO'), { kind: 'country', country: 'NO' });
  assert.equal(P(''), null);
  assert.equal(P('report=<script>'), null);
  assert.equal(P('tab=mine'), null);
});

const search = JSON.stringify([
  ['no-field-43437', 'Albuskjell', 'field', 'no', [2.889, 56.603, 3.103, 56.657], 'NO', 'Gas/condensate · approved for production', 0],
  ['no-field-26376286', 'Johan Sverdrup', 'field', 'no', [2.418, 58.658, 2.79, 58.923], 'NO', 'Oil · producing', 38.598],
  ['equinor', 'Equinor', 'company', 'no,uk', [-92.3, -25.5, 40.6, 72.6], '', '154 fields', 110.4],
  ['odd-"quoted"-[id]', 'Odd ] name "x"', 'facility', 'no', [1, 2], 'NO', 'Fpso', 1],
]);

test('findSearchRow cuts one row out of the index', () => {
  assert.equal(findSearchRow(search, 'no-field-26376286')[1], 'Johan Sverdrup');
  assert.equal(findSearchRow(search, 'equinor')[7], 110.4);
  assert.equal(findSearchRow(search, 'odd-"quoted"-[id]')[1], 'Odd ] name "x"');
  assert.equal(findSearchRow(search, 'no-field-2637'), null);
  assert.equal(findSearchRow(search, 'Johan Sverdrup'), null);
});

const lookup = JSON.stringify([
  { p: { id: 'no-field-43437', kind: 'field', name: 'Albuskjell' }, b: [1, 2, 3, 4] },
  { p: { id: 'no-field-26376286', kind: 'field', country: 'NO', name: 'Johan Sverdrup', status: 'Producing', hc: 'OIL', area: 'North sea', operator: 'Equinor Energy AS', discoveryYear: 2010, startYear: 2019, oe12: 38.598 }, b: [2.4, 58.6, 2.8, 58.9] },
]);

test('findLookupRecord cuts one record out of a lookup file', () => {
  assert.equal(findLookupRecord(lookup, 'no-field-26376286').p.operator, 'Equinor Energy AS');
  assert.equal(findLookupRecord(lookup, 'no-field-1'), null);
});

test('a field reads like the fact box', () => {
  assert.equal(Math.round(kboed(38.598)), 665);
  const d = describeFeature(findSearchRow(search, 'no-field-26376286'), findLookupRecord(lookup, 'no-field-26376286').p);
  assert.equal(d.title, 'Johan Sverdrup – oil field, Norway');
  assert.match(d.description, /^Producing oil field in the North Sea, Norway, operated by Equinor Energy AS\. 665 kboe\/d over the last 12 months\. Discovered 2010, on stream since 2019\./);
  // without the lookup file: the search row alone
  const s = describeFeature(findSearchRow(search, 'no-field-26376286'));
  assert.equal(s.title, 'Johan Sverdrup – oil field, Norway');
  assert.match(s.description, /^Producing oil field in Norway\. 665 kboe\/d/);
});

test('a platform, pipeline and a GEM field', () => {
  const plat = describeFeature(['no-facility-271245', 'OSEBERG A', 'facility', 'no', [2.8, 60.5], 'NO', 'Condeep 4 shafts', 1],
    { kind: 'facility', name: 'OSEBERG A', country: 'NO', category: 'fixed', operator: 'Equinor Energy AS', startup: '1988-12-01', belongsTo: 'OSEBERG' });
  assert.equal(plat.title, 'Oseberg A – platform, Norway');
  assert.match(plat.description, /^Platform in Norway – Condeep 4 shafts\. Operated by Equinor Energy AS\. Start-up 1988\. Part of Oseberg\./);
  const lng = describeFeature(['ogim-1', 'Risavika LNG Terminal', 'facility', 'no', [5.5, 58.9], 'NO', 'Lng export (liquefaction)', 1, 'ogim'],
    { kind: 'facility', category: 'lng', operator: 'North Sea Midstream Partners [100.00%]' });
  assert.equal(lng.title, 'Risavika LNG Terminal – LNG terminal, Norway');
  assert.match(lng.description, /^LNG terminal in Norway – LNG export \(liquefaction\)\. Operated by North Sea Midstream Partners\. /);
  const flare = describeFeature(['flare-1', 'Flaring – Sleipner Ost (Gamma)', 'flare', 'no', [1, 2], 'NO', '', 0, 'flaring']);
  assert.equal(flare.title, 'Flaring – Sleipner Ost (Gamma), Norway');
  const pipe = describeFeature(['no-pipeline-1', 'Statpipe', 'pipeline', 'no', [1, 2, 3, 4], 'NO', 'Gas 36"', 0]);
  assert.equal(pipe.title, 'Statpipe – pipeline, Norway');
  assert.match(pipe.description, /^Pipeline in Norway – Gas 36"\./);
  const ghawar = describeFeature(['me-field-ghawar', 'Ghawar', 'field', 'me', [1, 2, 3, 4], 'SA', 'Oil/gas · producing', 260.4],
    { kind: 'field', name: 'Ghawar', country: 'SA', status: 'Producing', hc: 'OIL/GAS', operator: 'Saudi Arabian Oil Co', oe12: 260.4, prodYear: 2025, prodBasis: 'estimate', startYear: 1951 });
  assert.equal(ghawar.title, 'Ghawar – oil & gas field, Saudi Arabia');
  assert.match(ghawar.description, /4\.5 Mboe\/d in 2025 \(estimate\)\./);
  const buHasa = describeFeature(['me-field-bu-hasa', 'Bu Hasa', 'field', 'me', [1, 2, 3, 4], 'AE', 'Oil/gas · producing', 37.72],
    { kind: 'field', name: 'Bu Hasa', country: 'AE', status: 'Producing', hc: 'OIL/GAS', oe12: 37.72, gas12: 0, prodYear: 2026, prodBasis: 'capacity' });
  assert.match(buHasa.description, /650 kboe\/d production capacity \(2026\)\./);
});

test('a field’s area reads as people write it', () => {
  const place = (area, country) => /^Producing field (.*?)\. /.exec(describeFeature(null, { kind: 'field', name: 'X', status: 'Producing', area, country }).description)?.[1];
  assert.equal(place('Abu Dhabi', 'AE'), 'in Abu Dhabi, United Arab Emirates');
  assert.equal(place('Alberta', 'CA'), 'in Alberta, Canada');
  assert.equal(place('Gulf', 'PG'), 'in Gulf, Papua New Guinea', 'a province');
  assert.equal(place('Norwegian sea', 'NO'), 'in the Norwegian Sea, Norway');
  assert.equal(place('Central North Sea', 'UK'), 'in the Central North Sea, United Kingdom');
  assert.equal(place('Gulf of America (federal offshore)', 'US'), 'in the Gulf of America (federal offshore), United States');
  assert.equal(place('Jeanne d\'Arc Basin', 'CA'), 'in the Jeanne d\'Arc Basin, Canada');
  assert.equal(place('Eastern', 'SA'), 'in the Eastern region, Saudi Arabia');
  assert.equal(place('federal offshore', 'MX'), 'in federal waters, Mexico');
  assert.equal(place('WoS', 'UK'), 'west of Shetland, United Kingdom');
  assert.equal(place('LAND', 'UK'), 'onshore, United Kingdom');
});

test('company, country, basin and tanker', () => {
  const c = describeCompany(findSearchRow(search, 'equinor'));
  assert.equal(c.title, 'Equinor – oil & gas company');
  assert.match(c.description, /^Equinor holds shares in 154 oil & gas fields, with equity production of 1\.9 Mboe\/d \(last 12 months or latest estimates\)\./);
  assert.equal(describeCountry('NO').title, 'Norway – oil & gas fields and infrastructure');
  assert.equal(describeCountry('UK', true).title, 'United Kingdom – oil & gas country report');
  const b = describeBasin({ id: 'permian', name: 'Permian Basin', kboed: 11474, fields: 440, top: ['Spraberry Trend', 'Wolfcamp', 'Bone Spring', 'X'], countries: ['US'] });
  assert.equal(b.title, 'Permian Basin – basin report');
  assert.match(b.description, /^11\.5 Mboe\/d of oil & gas from 440 producing fields in the United States\. Largest: Spraberry Trend, Wolfcamp, Bone Spring\./);
  const v = describeVessel({ m: 209217000, n: 'OTELLO', imo: 9684110, len: 104, c: 'product', dest: 'SE GOT' }, 209217000);
  assert.equal(v.title, 'OTELLO – product tanker');
  assert.match(v.description, /OTELLO \(IMO 9684110, 104 m\)\. Bound for SE GOT\./);
  assert.equal(describeVessel(undefined, 1).title, 'Tanker MMSI 1');
});

test('niceName title-cases register names only', () => {
  assert.equal(niceName('OSEBERG A'), 'Oseberg A');
  assert.equal(niceName('Equinor Energy AS'), 'Equinor Energy AS');
  assert.equal(niceName('BP'), 'BP');
});

test('metaTags escapes what it is given', () => {
  const html = metaTags({ title: 'A "B" <C>', description: 'x & y', url: 'https://crudeatlas.app/?id=a&b=1' });
  assert.match(html, /og:title" content="A &quot;B&quot; &lt;C&gt; · Crude Atlas"/);
  assert.match(html, /og:description" content="x &amp; y"/);
  assert.match(html, /og:url" content="https:\/\/crudeatlas.app\/\?id=a&amp;b=1"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/crudeatlas.app\/\?id=a&amp;b=1" \/>/);
  assert.doesNotMatch(html, /<C>/);
});

test('versionOf: the data version, for a tanker also its position\'s', async () => {
  const files = { 'https://d/current.json': '{"version":"20261222T211525","base":"v20261222T211525"}', 'https://d/live/ais/vessels.json': '{"generatedAt":"2026-12-22T21:52:00Z","vessels":[]}' };
  const at = (params) => versionOf(previewTarget(new URLSearchParams(params)), { dataUrl: 'https://d', getText: async (url) => files[url] });
  assert.equal(await at('id=no-field-43506'), '20261222T211525');
  assert.equal(await at('id=ais-257123000'), '20261222T211525-2026-12-22T21:52:00Z');
});

test('cacheKey: one entry per shared thing and version, whatever else the address says', () => {
  const key = (params) => cacheKey('https://x', 'share-image/1', previewTarget(new URLSearchParams(params)), '7');
  const one = key('id=no-field-43506');
  assert.equal(one, 'https://x/__share-image/1?id=no-field-43506&v=7');
  for (const same of ['id=no-field-43506&x=1', 'utm_source=a&id=no-field-43506&v=99', 'id=no-field-43506&company=equinor']) assert.equal(key(same), one);
  assert.notEqual(key('id=no-field-1'), one);
  // one tanker, one entry
  assert.equal(key('id=ais-0257123000'), key('id=ais-257123000'));
  assert.equal(key('id=ais-257123000.0'), key('id=ais-257123000'));
  // a feature's id cannot smuggle in a version of its own
  assert.notEqual(key('id=a%26v%3D7'), key('id=a'));
});

test('an old link to a company that is part of another one now shows that one', async () => {
  const files = {
    'https://d/current.json': JSON.stringify({ base: '/v1/', version: 'v1' }),
    'https://d/v1/tiles/lookup/search.json': JSON.stringify([['devon', 'Devon Energy', 'company', 'us', [-103, 31, -96, 36], '', '9 fields', 50]]),
    'https://d/v1/tiles/lookup/search-more.json': '[]',
  };
  const getText = async (u) => files[u] ?? files[u.replace(/([^:])\/\//g, '$1/')] ?? Promise.reject(new Error(u));
  const get = (id) => resolveTarget({ kind: 'company', id }, { dataUrl: 'https://d/', getText });
  assert.match(JSON.stringify((await get('devon')).d), /Devon Energy/);
  assert.match(JSON.stringify((await get('coterra-energy')).d), /Devon Energy/);
  assert.equal(await get('no-such-company'), null);
});
