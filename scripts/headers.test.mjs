import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { headersFile } from './headers.mjs';

const page = '<head><script>\n  let a = 1;\n</script><script type="module" crossorigin src="/assets/index.js"></script></head>';
const file = headersFile({ html: page, dataUrl: 'https://data.example.org/some/folder' });
const csp = (text = file) => Object.fromEntries(/Content-Security-Policy: (.*)/.exec(text)[1].split('; ').map((d) => { const [name, ...values] = d.split(' '); return [name, values]; }));
/** Does a source list allow this address? */
const allows = (list, url) => list.some((s) => { const u = new URL(url); return s.startsWith('https://*.') ? u.hostname.endsWith(s.slice(9)) : s === u.origin; });

test('the page may run its own inline script and no other', () => {
  const hash = createHash('sha256').update('\n  let a = 1;\n').digest('base64');
  assert.deepEqual(csp()['script-src'], ["'self'", `'sha256-${hash}'`, 'https://static.cloudflareinsights.com']);
});

test('no other site can frame the page, and browsers remember to use https', () => {
  assert.deepEqual(csp()['frame-ancestors'], ["'none'"]);
  assert.match(file, /\n {2}X-Frame-Options: DENY\n/);
  assert.match(file, /\n {2}Strict-Transport-Security: max-age=31536000\n/);
});

test('the data comes from its own address, when it has one', () => {
  assert.ok(allows(csp()['connect-src'], 'https://data.example.org/current.json'));
  assert.ok(!headersFile({ html: page }).includes('undefined'));
});

test('every address the map and the photos are read from is allowed', () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const urls = [...`${read('map/basemap.ts')}${read('map/layers.ts')}${read('lib/images.ts')}`.matchAll(/['`](https:\/\/[^'`$]+)/g)].map((m) => m[1]);
  assert.ok(urls.length >= 7, `found only ${urls.length} addresses`);
  for (const url of urls) assert.ok(allows(csp()['connect-src'], url), url);
  for (const url of ['https://upload.wikimedia.org/x.jpg', 'https://factpages.sodir.no/x.jpg']) assert.ok(allows(csp()['img-src'], url), url);
});

test('a line stays within what Cloudflare Pages reads', () => {
  for (const line of file.split('\n')) assert.ok(line.length <= 2000);
});
