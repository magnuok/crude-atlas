import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Linter } from 'eslint';
import { transformWithEsbuild } from 'vite';
import { TARGET } from './build-target.mjs';

/** Names a script uses without declaring them: those of the browser, or a mistake. */
const undeclared = (code) => {
  const found = new Linter().verify(code, { languageOptions: { ecmaVersion: 'latest', sourceType: 'module' }, linterOptions: { reportUnusedDisableDirectives: 'off' }, rules: { 'no-undef': 'error' } }, { allowInlineConfig: false });
  assert.ok(found.every((m) => m.ruleId === 'no-undef'), found.find((m) => m.ruleId !== 'no-undef')?.message);
  return new Set(found.map((m) => m.message.match(/'(.+?)'/)[1]));
};

for (const file of ['maplibre-gl.mjs', 'maplibre-gl-worker.mjs']) {
  test(`${file}: still whole after the build has made it smaller`, async () => {
    const published = await readFile(new URL(`../node_modules/maplibre-gl/dist/${file}`, import.meta.url), 'utf8');
    const { code } = await transformWithEsbuild(published, file, { minify: true, target: TARGET, format: 'esm', sourcemap: false });
    const known = undeclared(published);
    assert.deepEqual([...undeclared(code)].filter((name) => !known.has(name)), []);
  });
}
