import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { dispatchRequest } from '../workers/ais-cron/index.mjs';

const env = { GITHUB_TOKEN: 'tok', REPO: 'magnuok/crude-atlas', WORKFLOW: 'ais.yml', REF: 'main' };

test('dispatchRequest: a workflow_dispatch of ais.yml on main, with the token', () => {
  const { url, init } = dispatchRequest(env);
  assert.equal(url, 'https://api.github.com/repos/magnuok/crude-atlas/actions/workflows/ais.yml/dispatches');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer tok');
  assert.ok(init.headers['User-Agent']);
  assert.deepEqual(JSON.parse(init.body), { ref: 'main' });
});

test('dispatchRequest: refuses without a token or a repository', () => {
  assert.throws(() => dispatchRequest({ ...env, GITHUB_TOKEN: '' }), /GITHUB_TOKEN/);
  assert.throws(() => dispatchRequest({ ...env, REPO: 'no-slash' }), /REPO/);
});

test('scheduled: sends the dispatch; a refusal from GitHub makes the run fail (visible in the Worker logs)', async () => {
  const calls = [];
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => { calls.push([url, init]); return new Response(null, { status: 204 }); };
    await worker.scheduled({}, env, {});
    assert.equal(calls.length, 1);
    globalThis.fetch = async () => new Response('Bad credentials', { status: 401 });
    await assert.rejects(worker.scheduled({}, env, {}), /401.*Bad credentials/);
  } finally {
    globalThis.fetch = orig;
  }
});
