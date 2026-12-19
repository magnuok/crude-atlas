/**
 * Crude Atlas – AIS heartbeat (Cloudflare Worker with a cron trigger).
 *
 * GitHub starts only a fraction of the scheduled runs a workflow asks for (about 11 of 96 a day in
 * December 2026), so the live tanker positions and tracks went hours without an update. This Worker
 * starts .github/workflows/ais.yml itself (workflow_dispatch) on the cron in wrangler.toml – every 30
 * minutes, which stays inside GitHub Free's 2 000 Actions minutes a month even for a private repository.
 * The workflow's own schedule stays as a fallback.
 *
 * Settings (wrangler.toml [vars]): REPO (owner/name), WORKFLOW (file name), REF (branch).
 * Secret: GITHUB_TOKEN – a fine-grained token for this one repository with "Actions: read and write".
 * Setup: docs/DEPLOY.md → "Live tankers (AIS)".
 */

/** The GitHub API request that starts the workflow. */
export function dispatchRequest(env) {
  if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN is not set (wrangler secret put GITHUB_TOKEN)');
  if (!/^[\w.-]+\/[\w.-]+$/.test(env.REPO ?? '')) throw new Error(`REPO must be owner/name, got "${env.REPO}"`);
  const workflow = env.WORKFLOW || 'ais.yml';
  return {
    url: `https://api.github.com/repos/${env.REPO}/actions/workflows/${encodeURIComponent(workflow)}/dispatches`,
    init: {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'crude-atlas-ais-cron',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: env.REF || 'main' }),
    },
  };
}

export default {
  async scheduled(_event, env, _ctx) {
    const { url, init } = dispatchRequest(env);
    const res = await fetch(url, init);
    // 204 = started; anything else (expired token: 401, missing permission: 403) fails the invocation,
    // which shows up under the Worker's Logs / cron events in the Cloudflare dashboard
    if (res.status !== 204) throw new Error(`GitHub answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    console.log(`started ${env.WORKFLOW || 'ais.yml'} on ${env.REF || 'main'}`);
  },
};
