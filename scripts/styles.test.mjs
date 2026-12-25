import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../src/', import.meta.url);
const css = readFileSync(new URL('styles.css', root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const values = (property) => [...css.matchAll(new RegExp(`(?<![\\w-])${property}:\\s*([^;}]+)`, 'g'))].map((m) => m[1].trim());

test('text sizes come from the scale at the top of styles.css', () => {
  // the Tour's title grows with the screen
  const other = values('font-size').filter((v) => !/^var\(--fs-\w+\)$/.test(v) && v !== 'inherit' && !v.startsWith('clamp('));
  assert.deepEqual(other, []);
});

test('corners come from the scale at the top of styles.css, or are round', () => {
  const ok = (v) => v.split(/\s+/).every((part) => /^var\(--r-\w+\)$/.test(part) || ['0', '50%', 'inherit'].includes(part));
  assert.deepEqual(values('border-radius').filter((v) => !ok(v)), []);
});

test('charts, which take numbers, use sizes of the same scale', () => {
  const scale = (name) => [...css.matchAll(new RegExp(`--${name}-\\w+:\\s*(\\d+)px`, 'g'))].map((m) => Number(m[1]));
  const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.tsx'));
  for (const f of files) {
    const s = readFileSync(new URL(f, root), 'utf8');
    for (const [, v] of s.matchAll(/fontSize[:=]\s*\{?(\d+(?:\.\d+)?)/g)) assert.ok(scale('fs').includes(Number(v)), `${f}: fontSize ${v}`);
    for (const [, v] of s.matchAll(/borderRadius:\s*(\d+(?:\.\d+)?)/g)) assert.ok(scale('r').includes(Number(v)), `${f}: borderRadius ${v}`);
  }
});
